import Foundation
import ImageIO
import React

/// The iOS side of `cropImage` (src/camera/crop.ts): cuts a region of a photo
/// as displayed (EXIF orientation applied), scales it and writes a JPEG to the
/// app's own temporary directory. ImageIO decodes a downscaled, upright copy
/// first, so a 12 MP shot never sits whole in memory when the output is small.
@objc(VerifNerImage)
class VerifNerImage: NSObject {
    // One at a time, in order: the clean-up below runs before any crop.
    private let queue = DispatchQueue(label: "com.verifner.image")

    @objc static func requiresMainQueueSetup() -> Bool { false }

    override init() {
        super.init()
        // Files from an earlier run are never needed again.
        queue.async {
            let dir = VerifNerImage.outputDir()
            for name in (try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? [] {
                try? FileManager.default.removeItem(at: dir.appendingPathComponent(name))
            }
        }
    }

    static func outputDir() -> URL {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("verifner", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    @objc(crop:options:resolver:rejecter:)
    func crop(
        _ uri: String,
        options: NSDictionary,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        queue.async {
            do {
                resolve(try VerifNerImage.cropNow(uri, options))
            } catch {
                reject("crop_failed", error.localizedDescription, error)
            }
        }
    }

    struct Failure: LocalizedError {
        let errorDescription: String?
        init(_ message: String) { errorDescription = message }
    }

    private static func number(_ dict: NSDictionary?, _ key: String) throws -> CGFloat {
        guard let n = dict?[key] as? NSNumber else { throw Failure("missing \(key)") }
        return CGFloat(truncating: n)
    }

    static func cropNow(_ uri: String, _ options: NSDictionary) throws -> [String: Any] {
        let offset = options["offset"] as? NSDictionary
        let size = options["size"] as? NSDictionary
        let display = options["displaySize"] as? NSDictionary
        let region = CGRect(
            x: try number(offset, "x"), y: try number(offset, "y"),
            width: try number(size, "width"), height: try number(size, "height"))
        let outW = max(1, Int(try number(display, "width").rounded()))
        let outH = max(1, Int(try number(display, "height").rounded()))
        let quality = min(1, max(0.01, try number(options, "quality")))
        let withBase64 = (options["includeBase64"] as? Bool) ?? false

        let url = uri.contains("://") ? URL(string: uri) : URL(fileURLWithPath: uri)
        guard let url, url.isFileURL,
              let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
              let rawW = props[kCGImagePropertyPixelWidth] as? Int,
              let rawH = props[kCGImagePropertyPixelHeight] as? Int
        else { throw Failure("cannot read the photo") }

        // The photo as displayed: width and height swap for orientations 5 to 8.
        let orientation = (props[kCGImagePropertyOrientation] as? Int) ?? 1
        let shownW = CGFloat(orientation >= 5 ? rawH : rawW)
        let shownH = CGFloat(orientation >= 5 ? rawW : rawH)

        // An upright copy just large enough for the output.
        let scale = min(1, max(CGFloat(outW) / region.width, CGFloat(outH) / region.height))
        let maxPixels = max(1, Int(ceil(max(shownW, shownH) * scale)))
        let thumbOptions: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixels,
        ]
        guard let upright = CGImageSourceCreateThumbnailAtIndex(source, 0, thumbOptions as CFDictionary)
        else { throw Failure("cannot decode the photo") }

        let fx = CGFloat(upright.width) / shownW
        let fy = CGFloat(upright.height) / shownH
        let cut = CGRect(x: region.minX * fx, y: region.minY * fy, width: region.width * fx, height: region.height * fy)
            .integral
            .intersection(CGRect(x: 0, y: 0, width: upright.width, height: upright.height))
        guard !cut.isEmpty, let piece = upright.cropping(to: cut) else { throw Failure("empty region") }

        guard let ctx = CGContext(
            data: nil, width: outW, height: outH, bitsPerComponent: 8, bytesPerRow: 0,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
        else { throw Failure("cannot scale the photo") }
        ctx.interpolationQuality = .high
        ctx.draw(piece, in: CGRect(x: 0, y: 0, width: outW, height: outH))
        guard let out = ctx.makeImage() else { throw Failure("cannot scale the photo") }

        let data = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil)
        else { throw Failure("cannot encode the photo") }
        CGImageDestinationAddImage(dest, out, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
        guard CGImageDestinationFinalize(dest) else { throw Failure("cannot encode the photo") }

        let file = outputDir().appendingPathComponent("crop-\(UUID().uuidString).jpg")
        try (data as Data).write(to: file, options: .atomic)

        var result: [String: Any] = [
            "uri": file.absoluteString,
            "width": outW,
            "height": outH,
            "size": data.length,
        ]
        if withBase64 { result["base64"] = (data as Data).base64EncodedString() }
        return result
    }
}
