import assert from 'node:assert/strict';
import {
  BUILTIN_FACE_MODEL,
  cluster,
  DetectionMemory,
  faceProblem,
  FACE_SCORE,
  loadFaceFinder,
  unpackCascade,
  type Detection,
} from '../core/face';
import { FACEFINDER_BASE64 } from '../core/facefinder-data';
import { base64ToBytes } from '../core/pixels';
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

test('the cascade in the package unpacks and runs, with no download', async () => {
  const bytes = base64ToBytes(FACEFINDER_BASE64);
  assert.equal(bytes.byteLength, 239632);
  assert.doesNotThrow(() => unpackCascade(bytes));
  const fetchSpy = jest.spyOn(globalThis, 'fetch');
  try {
    const finder = await loadFaceFinder();
    assert.ok(finder, 'the built-in detector loads');
    assert.equal(await loadFaceFinder(BUILTIN_FACE_MODEL), finder, 'once');
    // A flat grey frame holds no face.
    assert.deepEqual(
      finder.detect(new Uint8Array(180 * 240).fill(128), 180, 240),
      []
    );
    assert.equal(fetchSpy.mock.calls.length, 0);
  } finally {
    fetchSpy.mockRestore();
  }
});

test('a download that stalls gives up, and the next selfie tries again', async () => {
  const url = 'https://example.test/stalled-facefinder';
  const signals: (AbortSignal | undefined)[] = [];
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation((_input, init) => {
      signals.push(init?.signal ?? undefined);
      return new Promise<Response>(() => {});
    });
  try {
    assert.equal(await loadFaceFinder(url, 20), null);
    assert.equal(signals[0]?.aborted, true, 'the request is aborted');
    assert.equal(await loadFaceFinder(url, 20), null);
    assert.equal(fetchMock.mock.calls.length, 2, 'a failure is not kept');
  } finally {
    fetchMock.mockRestore();
  }
});

test('a downloaded cascade is checked: a page served instead of the file gives null', async () => {
  const url = 'https://example.test/not-a-cascade';
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response('<html>not found</html>', { status: 200 }));
  try {
    assert.equal(await loadFaceFinder(url, 1000), null);
  } finally {
    fetchMock.mockRestore();
  }
});
