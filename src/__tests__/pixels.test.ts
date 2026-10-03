/* eslint-disable no-bitwise -- pixel and base64 arithmetic */
import assert from 'node:assert/strict';
import { encode } from 'jpeg-js';
import { base64ToBytes, jpegToGray } from '../core/pixels';
import { assess } from '../core/quality';

test('base64 decodes like Node, padded or not, URL-safe or not', () => {
  for (const n of [0, 1, 2, 3, 4, 5, 255, 1000]) {
    const bytes = Uint8Array.from(
      { length: n },
      (_, i) => (i * 37 + 11) & 0xff
    );
    const b64 = Buffer.from(bytes).toString('base64');
    assert.deepEqual(base64ToBytes(b64), bytes);
    assert.deepEqual(base64ToBytes(b64.replace(/[=]+$/, '')), bytes);
    assert.deepEqual(
      base64ToBytes(Buffer.from(bytes).toString('base64url')),
      bytes
    );
    assert.deepEqual(base64ToBytes(b64.replace(/(.{8})/g, '$1\n')), bytes);
  }
});

function jpeg(
  width: number,
  height: number,
  fn: (x: number, y: number) => number
): Uint8Array {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = fn(x, y);
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  return new Uint8Array(encode({ data, width, height }, 90).data);
}

test('a JPEG probe decodes to luma that the quality gate can score', () => {
  const sharp = jpeg(320, 200, (x, y) =>
    ((x >> 2) + (y >> 2)) % 2 ? 200 : 60
  );
  const g = jpegToGray(base64ToBytes(Buffer.from(sharp).toString('base64')));
  assert.equal(g.width, 320);
  assert.equal(g.height, 200);
  assert.equal(assess(g.gray, g.width, g.height).problem, null);
  const dark = jpegToGray(jpeg(320, 200, () => 12));
  assert.equal(assess(dark.gray, dark.width, dark.height).problem, 'dark');
  const flat = jpegToGray(jpeg(320, 200, () => 128));
  assert.equal(assess(flat.gray, flat.width, flat.height).problem, 'blur');
});

test('anything but a JPEG throws', () => {
  assert.throws(() => jpegToGray(new Uint8Array([1, 2, 3, 4])));
});
