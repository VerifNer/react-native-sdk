import Foundation
import React

/// The build without the NFC reader ($VerifNerNfcEnabled is not set): nothing to read with.
@objc(VerifNerNfc)
class VerifNerNfc: RCTEventEmitter {
    override static func requiresMainQueueSetup() -> Bool { false }

    override func supportedEvents() -> [String]! { ["VerifNerNfcProgress"] }

    @objc(availability:rejecter:)
    func availability(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
        resolve("unavailable")
    }

    @objc(read:resolver:rejecter:)
    func read(_ options: NSDictionary, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
        reject("unavailable", "The NFC reader is not part of this build", nil)
    }

    @objc(cancel:rejecter:)
    func cancel(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
        resolve(nil)
    }
}
