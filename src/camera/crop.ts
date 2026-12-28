// Crop, scale and re-encode a photo on the phone, with the package's own
// native module (android/…/VerifNerImageModule.kt, ios/VerifNerImage.swift).
// It reads the photo as displayed (EXIF orientation applied), cuts the region
// asked, scales it to the size asked and writes a JPEG to the app's private
// cache: never to shared or external storage. Files it wrote in an earlier
// run of the app are deleted when the module starts.
import { NativeModules } from 'react-native';

export interface CropOptions {
  /** Top-left of the region, in the photo as displayed. */
  offset: { x: number; y: number };
  size: { width: number; height: number };
  /** Size of the output, stretched to fit. */
  displaySize: { width: number; height: number };
  /** JPEG quality, 0 to 1. */
  quality: number;
  includeBase64?: boolean;
}

export interface CropResult {
  /** `file://` URI of the JPEG written. */
  uri: string;
  width: number;
  height: number;
  /** In bytes. */
  size: number;
  base64?: string;
}

interface NativeImage {
  crop(uri: string, options: CropOptions): Promise<CropResult>;
}

/**
 * Crops `uri` (a `file://` URI, or a `content://` URI on Android). Rejects
 * when the file cannot be read, or when the app was not rebuilt since the
 * SDK was installed (the native module is missing).
 */
export function cropImage(
  uri: string,
  options: CropOptions
): Promise<CropResult> {
  const native = NativeModules.VerifNerImage as NativeImage | undefined;
  if (!native) {
    return Promise.reject(
      new Error(
        "@verifner/react-native: the native module is missing. Rebuild the app after installing the SDK (Expo Go can't load it)."
      )
    );
  }
  return native.crop(uri, {
    offset: options.offset,
    size: options.size,
    displaySize: options.displaySize,
    quality: options.quality,
    includeBase64: options.includeBase64 === true,
  });
}
