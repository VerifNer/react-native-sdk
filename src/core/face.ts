/* eslint-disable no-bitwise -- the cascade is packed bits and fixed-point arithmetic */
// Copied from @verifner/web (src/face.ts): keep the detection identical; only
// the loading differs (the cascade ships in the package here).
// Face detection for the selfie guide: is there exactly one face, big enough,
// centred in the oval. A TypeScript port of pico.js by Nenad Markus (MIT,
// https://github.com/nenadmarkus/picojs) with its `facefinder` cascade (MIT,
// https://github.com/nenadmarkus/pico), about 240 KB, carried as base64 in
// facefinder-data.ts (scripts/facefinder.mjs): a slow connection took minutes
// to download it, so the face checks never came on. Pure JavaScript: it runs
// under Hermes as in a browser. If it cannot load, the selfie falls back to
// the sharpness and light checks alone.

import { FACEFINDER_BASE64 } from './facefinder-data';
import { base64ToBytes } from './pixels';

/** `faceModel`'s default: the cascade that ships in the package, no download. */
export const BUILTIN_FACE_MODEL = 'builtin';

/** The same cascade on cdn.verifner.com, as @verifner/web loads it. */
export const FACE_MODEL_URL = 'https://cdn.verifner.com/models/facefinder';
/** @deprecated The cascade now ships in the package: use `BUILTIN_FACE_MODEL`, or `FACE_MODEL_URL` for the download. */
export const DEFAULT_FACE_MODEL_URL = FACE_MODEL_URL;

/** How long a download may take before the selfie goes on without face checks. */
export const FACE_MODEL_TIMEOUT_MS = 10_000;

/** Rows, columns, size, score: pico's detection tuple. */
export type Detection = [row: number, col: number, size: number, score: number];
type Classify = (
  r: number,
  c: number,
  s: number,
  pixels: Uint8Array,
  ldim: number
) => number;

/** Builds the classifier from a cascade file. */
export function unpackCascade(bytes: Uint8Array): Classify {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The first 8 bytes are the version and training data.
  let p = 8;
  const tdepth = view.getInt32(p, true);
  p += 4;
  const ntrees = view.getInt32(p, true);
  p += 4;
  // A wrong file (an HTML page served for a missing path) must fail here, not detect nonsense.
  if (tdepth < 1 || tdepth > 12 || ntrees < 1 || ntrees > 5000)
    throw new Error('not a pico cascade');
  const pow2 = 2 ** tdepth;
  if (bytes.byteLength !== 16 + ntrees * (4 * pow2 - 4 + 4 * pow2 + 4))
    throw new Error('truncated cascade');
  const tcodes = new Int8Array(ntrees * 4 * pow2);
  const tpreds = new Float32Array(ntrees * pow2);
  const thresh = new Float32Array(ntrees);
  for (let t = 0; t < ntrees; t++) {
    // Binary tests of the internal nodes; the first four codes are padding.
    const codes = bytes.subarray(p, p + 4 * pow2 - 4);
    tcodes.set(
      new Int8Array(codes.buffer, codes.byteOffset, codes.byteLength),
      t * 4 * pow2 + 4
    );
    p += 4 * pow2 - 4;
    for (let i = 0; i < pow2; i++) {
      tpreds[t * pow2 + i] = view.getFloat32(p, true);
      p += 4;
    }
    thresh[t] = view.getFloat32(p, true);
    p += 4;
  }
  return (r, c, s, pixels, ldim) => {
    r *= 256;
    c *= 256;
    let root = 0;
    let o = 0;
    for (let i = 0; i < ntrees; i++) {
      let idx = 1;
      for (let j = 0; j < tdepth; j++) {
        const k = root + 4 * idx;
        idx =
          2 * idx +
          (pixels[
            ((r + tcodes[k]! * s) >> 8) * ldim + ((c + tcodes[k + 1]! * s) >> 8)
          ]! <=
          pixels[
            ((r + tcodes[k + 2]! * s) >> 8) * ldim +
              ((c + tcodes[k + 3]! * s) >> 8)
          ]!
            ? 1
            : 0);
      }
      o += tpreds[pow2 * i + idx - pow2]!;
      if (o <= thresh[i]!) return -1;
      root += 4 * pow2;
    }
    return o - thresh[ntrees - 1]!;
  };
}

export interface ScanParams {
  shiftfactor: number;
  minsize: number;
  maxsize: number;
  scalefactor: number;
}

/** Slides the classifier over a grayscale image at growing scales. */
export function runCascade(
  gray: Uint8Array,
  rows: number,
  cols: number,
  classify: Classify,
  p: ScanParams
): Detection[] {
  const out: Detection[] = [];
  for (let scale = p.minsize; scale <= p.maxsize; scale *= p.scalefactor) {
    const step = Math.max(p.shiftfactor * scale, 1) >> 0;
    const offset = (scale / 2 + 1) >> 0;
    for (let r = offset; r <= rows - offset; r += step) {
      for (let c = offset; c <= cols - offset; c += step) {
        const q = classify(r, c, scale, gray, cols);
        if (q > 0) out.push([r, c, scale, q]);
      }
    }
  }
  return out;
}

function iou(a: Detection, b: Detection): number {
  const overR = Math.max(
    0,
    Math.min(a[0] + a[2] / 2, b[0] + b[2] / 2) -
      Math.max(a[0] - a[2] / 2, b[0] - b[2] / 2)
  );
  const overC = Math.max(
    0,
    Math.min(a[1] + a[2] / 2, b[1] + b[2] / 2) -
      Math.max(a[1] - a[2] / 2, b[1] - b[2] / 2)
  );
  return (overR * overC) / (a[2] * a[2] + b[2] * b[2] - overR * overC);
}

/** Non-maximum suppression: overlapping hits become one detection, their scores summed. */
export function cluster(dets: Detection[], threshold = 0.2): Detection[] {
  const sorted = [...dets].sort((a, b) => b[3] - a[3]);
  const taken = new Array<boolean>(sorted.length).fill(false);
  const out: Detection[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (taken[i]) continue;
    let r = 0;
    let c = 0;
    let s = 0;
    let q = 0;
    let n = 0;
    for (let j = i; j < sorted.length; j++) {
      if (iou(sorted[i]!, sorted[j]!) > threshold) {
        taken[j] = true;
        r += sorted[j]![0];
        c += sorted[j]![1];
        s += sorted[j]![2];
        q += sorted[j]![3];
        n++;
      }
    }
    out.push([r / n, c / n, s / n, q]);
  }
  return out;
}

/** Keeps the last few frames' detections, so one missed frame does not flip the message. */
export class DetectionMemory {
  private readonly frames: Detection[][];
  private i = 0;
  constructor(size = 5) {
    this.frames = Array.from({ length: size }, () => []);
  }
  push(dets: Detection[]): Detection[] {
    this.frames[this.i] = dets;
    this.i = (this.i + 1) % this.frames.length;
    return this.frames.flat();
  }
}

/** Above this clustered score a detection counts as a face (pico's webcam demo uses 50). */
export const FACE_SCORE = 50;

export type FaceProblem =
  'noFace' | 'manyFaces' | 'faceFar' | 'faceClose' | 'faceOffCenter';

/**
 * What the person should fix, from the faces found in a frame of the whole
 * stage (`width` × `height`), given the oval guide centred in it. Null: one
 * face, the right size, in the oval.
 */
export function faceProblem(
  faces: Detection[],
  width: number,
  height: number,
  oval: { span: number; ratio: number }
): FaceProblem | null {
  const real = faces.filter((f) => f[3] >= FACE_SCORE);
  if (real.length === 0) return 'noFace';
  if (real.length > 1) return 'manyFaces';
  const [r, c, s] = real[0]!;
  const ovalW = width * oval.span;
  const ovalH = ovalW / oval.ratio;
  // pico's box is the face itself, a little narrower than the head the oval frames.
  if (s < ovalW * 0.42) return 'faceFar';
  if (s > ovalW * 1.05) return 'faceClose';
  if (
    Math.abs(c - width / 2) > ovalW * 0.18 ||
    Math.abs(r - height / 2) > ovalH * 0.16
  )
    return 'faceOffCenter';
  return null;
}

export interface FaceFinder {
  /** Faces in a grayscale frame, clustered and smoothed over the last frames. */
  detect(gray: Uint8Array, width: number, height: number): Detection[];
}

const loads = new Map<string, Promise<FaceFinder | null>>();

function finderFrom(bytes: Uint8Array): FaceFinder {
  const classify = unpackCascade(bytes);
  const memory = new DetectionMemory(5);
  return {
    detect(gray: Uint8Array, width: number, height: number) {
      const min = Math.round(Math.min(width, height) * 0.15);
      const dets = runCascade(gray, height, width, classify, {
        shiftfactor: 0.1,
        minsize: min,
        maxsize: Math.min(width, height),
        scalefactor: 1.1,
      });
      // As in pico's own demo: merge the raw hits of the last frames, then cluster, then threshold.
      return cluster(memory.push(dets), 0.2);
    },
  };
}

/**
 * The whole file, or a rejection after `ms`: React Native's fetch resolves only
 * once the body is in, and on a weak connection that can be never.
 */
async function download(url: string, ms: number): Promise<Uint8Array> {
  const ctrl =
    typeof AbortController === 'function' ? new AbortController() : undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctrl?.abort();
      reject(new Error('timeout'));
    }, ms);
  });
  try {
    return await Promise.race([
      fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
        .then((r) =>
          r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))
        )
        .then((buf) => new Uint8Array(buf)),
      timeout,
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * The detector: `BUILTIN_FACE_MODEL` unpacks the cascade in the package, a URL
 * downloads one (within `timeoutMs`). Loaded once; resolves null when it
 * cannot, and the selfie goes on without it. A failure is forgotten, so the
 * next selfie tries again.
 */
export function loadFaceFinder(
  model: string = BUILTIN_FACE_MODEL,
  timeoutMs: number = FACE_MODEL_TIMEOUT_MS
): Promise<FaceFinder | null> {
  const known = loads.get(model);
  if (known) return known;
  const bytes =
    model === BUILTIN_FACE_MODEL
      ? Promise.resolve().then(() => base64ToBytes(FACEFINDER_BASE64))
      : download(model, timeoutMs);
  const p = bytes.then(finderFrom).catch(() => {
    loads.delete(model);
    return null;
  });
  loads.set(model, p);
  return p;
}
