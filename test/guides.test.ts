import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROP_MARGIN, GUIDES, cropRegion, fitWithin, guideRect } from '../src/core/guides';

test('the guide is centred and spans its share of the stage width', () => {
  const g = guideRect({ width: 300, height: 400 }, GUIDES.cni);
  assert.equal(g.width, 270);
  assert.ok(Math.abs(g.height - 270 / (85.6 / 54)) < 1e-9);
  assert.equal(g.x, 15);
  assert.ok(Math.abs(g.y + g.height / 2 - 200) < 1e-9);
});

test('a guide too tall for the stage shrinks to fit its height', () => {
  const g = guideRect({ width: 400, height: 200 }, GUIDES.cni_old);
  assert.ok(g.height <= 180 + 1e-9);
  assert.ok(Math.abs(g.width / g.height - GUIDES.cni_old.ratio) < 1e-9);
});

test('a photo with the stage aspect maps by plain scaling', () => {
  // 3:4 stage, 3:4 photo four times larger: no hidden band.
  const stage = { width: 300, height: 400 };
  const r = cropRegion(stage, { width: 1200, height: 1600 }, GUIDES.cni, 0);
  const g = guideRect(stage, GUIDES.cni);
  assert.equal(r.x, Math.floor(g.x * 4));
  assert.equal(r.y, Math.floor(g.y * 4));
  assert.ok(Math.abs(r.width - g.width * 4) <= 1);
  assert.ok(Math.abs(r.height - g.height * 4) <= 1);
});

test('a taller photo is cropped by the cover fit: the hidden top band is skipped', () => {
  // Stage 300×300, photo 1000×2000: scale 0.3, 500 px hidden above and below.
  const stage = { width: 300, height: 300 };
  const r = cropRegion(stage, { width: 1000, height: 2000 }, GUIDES.cni, 0);
  const g = guideRect(stage, GUIDES.cni);
  assert.equal(r.x, Math.floor(g.x / 0.3));
  assert.equal(r.y, Math.floor(500 + g.y / 0.3));
});

test('the margin grows the crop and never leaves the image', () => {
  const stage = { width: 300, height: 400 };
  const img = { width: 1200, height: 1600 };
  // The paper card's guide is narrow enough for the full margin on every side.
  const tight = cropRegion(stage, img, GUIDES.cni_old, 0);
  const loose = cropRegion(stage, img, GUIDES.cni_old);
  assert.ok(Math.abs(loose.width - tight.width * (1 + 2 * CROP_MARGIN)) <= 2);
  assert.ok(Math.abs(loose.height - tight.height * (1 + 2 * CROP_MARGIN)) <= 2);
  // The CNI spans 90 % of the width: the side margin stops at the image edge.
  const card = cropRegion(stage, img, GUIDES.cni);
  assert.equal(card.x, 0);
  assert.equal(card.width, 1200);
  const huge = cropRegion(stage, img, GUIDES.cni, 1);
  assert.equal(huge.x, 0);
  assert.equal(huge.width, 1200);
  assert.ok(huge.y >= 0 && huge.y + huge.height <= 1600);
});

test('fitWithin scales the long edge down, never up', () => {
  assert.deepEqual(fitWithin({ width: 4000, height: 3000 }, 1600), { width: 1600, height: 1200 });
  assert.deepEqual(fitWithin({ width: 800, height: 600 }, 1600), { width: 800, height: 600 });
});
