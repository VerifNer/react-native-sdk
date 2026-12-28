/* eslint-disable no-bitwise -- pixel and base64 arithmetic */
// From a small JPEG (base64, as the native crop returns it) to the grayscale
// bytes `quality.ts` scores. Pure JavaScript, so it runs the same on both
// platforms and under node:test; meant for ~320 px probes, not full photos.
import decode from 'jpeg-js/lib/decoder';
import { toGray } from './quality';

const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = (() => {
  const t = new Int16Array(128).fill(-1);
  for (let i = 0; i < ALPHABET.length; i++) t[ALPHABET.charCodeAt(i)] = i;
  // URL-safe variants, in case a platform hands those back.
  t['-'.charCodeAt(0)] = 62;
  t['_'.charCodeAt(0)] = 63;
  return t;
})();

/** Standard or URL-safe base64, with or without padding or line breaks, to bytes. */
export function base64ToBytes(b64: string): Uint8Array {
  const out = new Uint8Array(Math.floor((b64.length * 3) / 4));
  let n = 0;
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < b64.length; i++) {
    const c = b64.charCodeAt(i);
    const v = c < 128 ? LOOKUP[c]! : -1;
    if (v < 0) continue; // padding, whitespace
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[n++] = (acc >> bits) & 0xff;
    }
  }
  return out.subarray(0, n);
}

export interface GrayImage {
  gray: Uint8Array;
  width: number;
  height: number;
}

/** Decode a JPEG to luma. Throws on anything that is not a JPEG. */
export function jpegToGray(jpeg: Uint8Array): GrayImage {
  const img = decode(jpeg, {
    useTArray: true,
    formatAsRGBA: true,
    maxResolutionInMP: 4,
    maxMemoryUsageInMB: 64,
  });
  return {
    gray: toGray(img.data, img.width, img.height),
    width: img.width,
    height: img.height,
  };
}
