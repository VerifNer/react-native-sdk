// Image work on the phone, through @react-native-community/image-editor:
// crop a document to its guide, scale to 1600 px and re-encode to about
// 300 KB for 3G (the same budget as @verifner/web), and make the small probes
// the live quality gate scores.
import ImageEditor from '@react-native-community/image-editor';
import { Image } from 'react-native';
import type { ImageFile } from '../api/types';
import {
  cropRegion,
  fitWithin,
  visibleRegion,
  type Guide,
  type Rect,
  type Size,
} from '../core/guides';
import { base64ToBytes, jpegToGray } from '../core/pixels';
import { faceProblem, type FaceFinder, type FaceProblem } from '../core/face';
import { assess, type FrameQuality } from '../core/quality';
import type { Discard } from '../files';

/** Long edge of an upload: what the API normalises to, so nothing the model uses is lost. */
export const MAX_EDGE = 1600;
export const TARGET_BYTES = 300 * 1024;
/** 0.6 is the floor below which the MRZ starts to smear. */
export const QUALITY_STEPS = [0.85, 0.75, 0.65, 0.6] as const;
/** Width of a quality probe; `QUALITY.minSharpness` is measured at about this size. */
export const PROBE_WIDTH = 320;

const whole = (img: Size): Rect => ({
  x: 0,
  y: 0,
  width: img.width,
  height: img.height,
});

/**
 * The upload for a capture: the region under the guide when `stage` and
 * `guide` are given (documents shot with the camera), else the whole image
 * (the selfie, a photo from the gallery). The tries that came out too heavy
 * are discarded, and so is `img` when `ownSource` says the flow made it (a
 * camera shot, never a picture from the person's gallery).
 */
export async function prepareUpload(
  img: ImageFile,
  crop?: { stage: Size; guide: Guide },
  files: { discard?: Discard; ownSource?: boolean } = {}
): Promise<ImageFile> {
  const discard = files.discard ?? (() => {});
  try {
    const region = crop ? cropRegion(crop.stage, img, crop.guide) : whole(img);
    const displaySize = fitWithin(region, MAX_EDGE);
    let out: ImageFile | null = null;
    try {
      for (const quality of QUALITY_STEPS) {
        const r = await ImageEditor.cropImage(img.uri, {
          offset: { x: region.x, y: region.y },
          size: { width: region.width, height: region.height },
          displaySize,
          resizeMode: 'stretch',
          quality,
          format: 'jpeg',
        });
        if (out) discard(out.uri);
        out = { uri: r.uri, width: r.width, height: r.height };
        if (r.size <= TARGET_BYTES) break;
      }
    } catch (e) {
      // A later try failed: the earlier, heavier one is not returned, so it goes.
      if (out) discard(out.uri);
      throw e;
    }
    return out!;
  } finally {
    if (files.ownSource) discard(img.uri);
  }
}

/**
 * Long edge of the photo check's copy: the API shrinks what it gets to 1024 px
 * before asking the model, so a larger file only costs time on the network.
 */
export const PRECHECK_EDGE = 1024;

/** The photo check's copy is re-encoded at the uploads' own floor, which keeps the MRZ legible. */
export const PRECHECK_QUALITY = 0.6;

/** The size of a file as displayed, with its EXIF rotation applied. */
export type SizeOf = (uri: string) => Promise<Size>;
const displayedSize: SizeOf = (uri) =>
  new Promise((resolve, reject) =>
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject)
  );

/**
 * The copy of a reviewed photo sent to the photo check: the whole image, at
 * most 1024 px and at quality 0.6, so the model sees what it saw before and
 * a slow connection sends much less. Always re-encoded: a document cropped
 * from the camera is often under 1024 px already, and the upload's first try
 * is quality 0.85. Null when it cannot be made; the caller deletes it.
 *
 * The size comes from the file as displayed, not from `img`: on Android the
 * upload keeps the camera's EXIF rotation, and the image editor reports its
 * stored size, sideways for a portrait shot; cropping "the whole image" with
 * that size then falls outside it once the editor applies the rotation.
 */
export async function precheckCopy(
  img: ImageFile,
  sizeOf: SizeOf = displayedSize
): Promise<ImageFile | null> {
  try {
    const shown = await sizeOf(img.uri);
    const r = await ImageEditor.cropImage(img.uri, {
      offset: { x: 0, y: 0 },
      size: shown,
      displaySize: fitWithin(shown, PRECHECK_EDGE),
      resizeMode: 'stretch',
      quality: PRECHECK_QUALITY,
      format: 'jpeg',
    });
    return { uri: r.uri, width: r.width, height: r.height };
  } catch {
    return null;
  }
}

/** Long edge of a liveness frame, as in @verifner/web. */
export const LIVENESS_EDGE = 320;

/**
 * A liveness frame from a preview snapshot: the whole frame at 320 px, JPEG,
 * base64. Null when it cannot be made. Both files are deleted at once.
 */
export async function livenessFrame(
  frame: ImageFile,
  discard: Discard = () => {}
): Promise<string | null> {
  try {
    const r = await ImageEditor.cropImage(frame.uri, {
      offset: { x: 0, y: 0 },
      size: { width: frame.width, height: frame.height },
      displaySize: fitWithin(whole(frame), LIVENESS_EDGE),
      resizeMode: 'stretch',
      quality: 0.7,
      format: 'jpeg',
      includeBase64: true,
    });
    discard(r.uri);
    return r.base64 ?? null;
  } catch {
    return null;
  } finally {
    discard(frame.uri);
  }
}

/** Width of the frame the face detector scans, as in @verifner/web. */
export const FACE_PROBE_WIDTH = 180;

/**
 * The faces in what the person sees (the whole stage, at 180 px wide), and
 * what to fix about them, given the oval guide; null: one face, well placed.
 * Undefined when the frame cannot be read. Never deletes `frame`.
 */
export async function probeFace(
  frame: ImageFile,
  stage: Size,
  guide: Guide,
  finder: FaceFinder,
  discard: Discard = () => {}
): Promise<FaceProblem | null | undefined> {
  try {
    const region = visibleRegion(stage, frame);
    const width = Math.min(FACE_PROBE_WIDTH, region.width);
    const height = Math.max(
      8,
      Math.round((width * region.height) / region.width)
    );
    const r = await ImageEditor.cropImage(frame.uri, {
      offset: { x: region.x, y: region.y },
      size: { width: region.width, height: region.height },
      displaySize: { width, height },
      resizeMode: 'stretch',
      quality: 0.9,
      format: 'jpeg',
      includeBase64: true,
    });
    discard(r.uri);
    if (!r.base64) return undefined;
    const g = jpegToGray(base64ToBytes(r.base64));
    // The oval's span is a share of the stage width, as in the frame scanned.
    return faceProblem(
      finder.detect(g.gray, g.width, g.height),
      g.width,
      g.height,
      guide
    );
  } catch {
    return undefined;
  }
}

/**
 * Score a preview frame: the guide's region for a document, the oval's for a
 * selfie, at probe size. Null when the frame cannot be read; the caller then
 * treats the frame as unknown, never as bad.
 */
export async function probeQuality(
  frame: ImageFile,
  stage: Size,
  guide: Guide,
  discard: Discard = () => {},
  keepFrame = false
): Promise<FrameQuality | null> {
  try {
    const region = cropRegion(stage, frame, guide, 0);
    const scale = Math.min(1, PROBE_WIDTH / region.width);
    const r = await ImageEditor.cropImage(frame.uri, {
      offset: { x: region.x, y: region.y },
      size: { width: region.width, height: region.height },
      displaySize: {
        width: Math.max(8, Math.round(region.width * scale)),
        height: Math.max(8, Math.round(region.height * scale)),
      },
      resizeMode: 'stretch',
      quality: 0.9,
      format: 'jpeg',
      includeBase64: true,
    });
    discard(r.uri);
    if (!r.base64) return null;
    const g = jpegToGray(base64ToBytes(r.base64));
    return assess(g.gray, g.width, g.height);
  } catch {
    return null;
  } finally {
    // The snapshot is only ever read here (or by probeFace before this).
    if (!keepFrame) discard(frame.uri);
  }
}
