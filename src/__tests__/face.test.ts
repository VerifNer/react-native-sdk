import assert from 'node:assert/strict';
import {
  cluster,
  DetectionMemory,
  faceProblem,
  FACE_SCORE,
  type Detection,
} from '../core/face';
import { GUIDES, visibleRegion } from '../core/guides';

const W = 180;
const H = 240;
const oval = GUIDES.selfie;
const face = (
  r: number,
  c: number,
  s: number,
  q = FACE_SCORE + 10
): Detection => [r, c, s, q];

test('one well-placed face is fine; the rest says what to fix', () => {
  const ovalW = W * oval.span;
  assert.equal(
    faceProblem([face(H / 2, W / 2, ovalW * 0.7)], W, H, oval),
    null
  );
  assert.equal(faceProblem([], W, H, oval), 'noFace');
  assert.equal(
    faceProblem([face(H / 2, W / 2, ovalW * 0.7, FACE_SCORE - 1)], W, H, oval),
    'noFace',
    'weak hits do not count'
  );
  assert.equal(
    faceProblem(
      [face(H / 2, W / 2, ovalW * 0.7), face(40, 40, 50)],
      W,
      H,
      oval
    ),
    'manyFaces'
  );
  assert.equal(
    faceProblem([face(H / 2, W / 2, ovalW * 0.3)], W, H, oval),
    'faceFar'
  );
  assert.equal(
    faceProblem([face(H / 2, W / 2, ovalW * 1.2)], W, H, oval),
    'faceClose'
  );
  assert.equal(
    faceProblem([face(H / 2, W / 2 + ovalW * 0.3, ovalW * 0.7)], W, H, oval),
    'faceOffCenter'
  );
  assert.equal(
    faceProblem([face(H / 2 - ovalW, W / 2, ovalW * 0.7)], W, H, oval),
    'faceOffCenter'
  );
});

test('clustering merges overlapping hits and sums their scores; memory spans frames', () => {
  const merged = cluster([
    face(100, 100, 50, 10),
    face(102, 101, 52, 12),
    face(30, 30, 20, 5),
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0]![3], 22);
  const m = new DetectionMemory(3);
  m.push([face(1, 1, 1, 1)]);
  m.push([]);
  assert.equal(m.push([face(2, 2, 2, 2)]).length, 2);
  assert.equal(m.push([]).length, 1, 'the oldest frame drops out');
});

test('the face frame is what the person sees of a cover-fitted image', () => {
  // A 4:3 portrait photo on a taller stage: the sides are hidden.
  assert.deepEqual(
    visibleRegion({ width: 300, height: 500 }, { width: 960, height: 1280 }),
    { x: 96, y: 0, width: 768, height: 1280 }
  );
  // A stage of the same shape: everything shows.
  assert.deepEqual(
    visibleRegion({ width: 300, height: 400 }, { width: 960, height: 1280 }),
    { x: 0, y: 0, width: 960, height: 1280 }
  );
});
