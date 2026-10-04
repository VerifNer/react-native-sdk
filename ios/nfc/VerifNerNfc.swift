import CoreNFC
import Foundation
import NFCPassportReader
import React

/// Reads EF.SOD, EF.DG1 and (optionally) EF.DG2 with CoreNFC. iOS shows its
/// own NFC sheet; the person holds the top of the iPhone on the document.
///
/// The app needs the "Near Field Communication Tag Reading" capability, and in
/// Info.plist `NFCReaderUsageDescription` plus
/// `com.apple.developer.nfc.readersession.iso7816.select-identifiers` =
/// [`A0000002471001`] (the eMRTD application). See docs/nfc.md.
@objc(VerifNerNfc)
class VerifNerNfc: RCTEventEmitter {
    private var reading = false
    private var listening = false

    override static func requiresMainQueueSetup() -> Bool { false }

    override func supportedEvents() -> [String]! { ["VerifNerNfcProgress"] }

    override func startObserving() { listening = true }

    override func stopObserving() { listening = false }

    @objc(availability:rejecter:)
    func availability(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
        resolve(NFCTagReaderSession.readingAvailable ? "ready" : "unavailable")
    }

    @objc(cancel:rejecter:)
    func cancel(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
        // The system sheet has its own Cancel button; a session cannot be closed from outside the reader.
        resolve(nil)
    }

    @objc(read:resolver:rejecter:)
    func read(_ options: NSDictionary, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
        guard NFCTagReaderSession.readingAvailable else {
            return reject("unavailable", "This device cannot read NFC tags", nil)
        }
        guard let number = options["documentNumber"] as? String, let birth = options["dateOfBirth"] as? String, let expiry = options["dateOfExpiry"] as? String else {
            return reject("failed", "documentNumber, dateOfBirth and dateOfExpiry are required", nil)
        }
        let readPortrait = options["readPortrait"] as? Bool ?? true
        Task { @MainActor in
            guard !self.reading else {
                return reject("busy", "A reading is already in progress", nil)
            }
            self.reading = true
            defer { self.reading = false }
            do {
                let model = try await PassportReader().readPassport(
                    mrzKey: Self.accessString(number: number, birth: birth, expiry: expiry),
                    tags: readPortrait ? [.COM, .SOD, .DG1, .DG2] : [.COM, .SOD, .DG1],
                    skipSecureElements: true,
                    // Chip Authentication would only prove anything to the phone; the server does not see it.
                    skipCA: true,
                    skipPACE: false,
                    customDisplayMessage: { [weak self] message in
                        switch message {
                        case .requestPresentPassport:
                            self?.progress("waiting", 0)
                            return Self.text(.waiting)
                        case .authenticatingWithPassport:
                            self?.progress("access", 0)
                            return Self.text(.access)
                        case let .readingDataGroupProgress(group, percent):
                            self?.progress(Self.step(group), Double(percent) / 100)
                            return Self.text(.reading(percent))
                        case .successfulRead:
                            self?.progress("done", 1)
                            return Self.text(.done)
                        default:
                            return nil
                        }
                    }
                )
                guard let sod = model.getDataGroup(.SOD)?.data, let dg1 = model.getDataGroup(.DG1)?.data else {
                    return reject("failed", "The chip did not return EF.SOD and EF.DG1", nil)
                }
                var out: [String: Any] = [
                    "sod": Data(sod).base64EncodedString(),
                    "dg1": Data(dg1).base64EncodedString(),
                ]
                if readPortrait, let dg2 = model.getDataGroup(.DG2)?.data {
                    out["dg2"] = Data(dg2).base64EncodedString()
                }
                resolve(out)
            } catch let error as NFCPassportReaderError {
                reject(Self.code(error), error.localizedDescription, error)
            } catch {
                reject("failed", error.localizedDescription, error)
            }
        }
    }

    private func progress(_ step: String, _ fraction: Double) {
        DispatchQueue.main.async {
            guard self.listening else { return }
            self.sendEvent(withName: "VerifNerNfcProgress", body: ["step": step, "fraction": fraction])
        }
    }

    private static func step(_ group: DataGroupId) -> String {
        switch group {
        case .SOD: return "sod"
        case .DG2: return "dg2"
        default: return "dg1"
        }
    }

    /// The JavaScript `ChipReadErrorCode` values.
    private static func code(_ error: NFCPassportReaderError) -> String {
        switch error {
        case .UserCanceled, .TimeOutError: return "cancelled"
        case .InvalidMRZKey: return "accessDenied"
        case .ConnectionError: return "tagLost"
        case .NFCNotSupported: return "unavailable"
        case .TagNotValid: return "notADocumentChip"
        default: return "failed"
        }
    }

    /// The MRZ information the reader expects: each field followed by its
    /// check digit, a document number under nine characters padded with fillers.
    static func accessString(number: String, birth: String, expiry: String) -> String {
        let n = number.count < 9 ? number.padding(toLength: 9, withPad: "<", startingAt: 0) : number
        return n + checkDigit(n) + birth + checkDigit(birth) + expiry + checkDigit(expiry)
    }

    static func checkDigit(_ s: String) -> String {
        let weights = [7, 3, 1]
        var sum = 0
        for (i, c) in s.enumerated() {
            let v: Int
            if let d = c.wholeNumberValue { v = d } else if c == "<" { v = 0 } else { v = Int(c.asciiValue ?? 55) - 55 }
            sum += v * weights[i % 3]
        }
        return String(sum % 10)
    }

    private enum Message { case waiting, access, reading(Int), done }

    /// The text on the system sheet, French or English from the device language.
    private static func text(_ m: Message) -> String {
        let fr = Locale.preferredLanguages.first?.hasPrefix("fr") ?? false
        switch m {
        case .waiting:
            return fr ? "Posez le haut de l’iPhone sur la page photo du passeport (ou au dos de la carte) et ne bougez plus."
                : "Hold the top of your iPhone on the passport photo page (or the back of the card) and keep still."
        case .access:
            return fr ? "Ouverture de la puce…" : "Opening the chip…"
        case let .reading(percent):
            let filled = max(0, min(10, percent / 10))
            return (fr ? "Lecture de la puce\n" : "Reading the chip\n") + String(repeating: "●", count: filled) + String(repeating: "○", count: 10 - filled)
        case .done:
            return fr ? "Puce lue." : "Chip read."
        }
    }
}
