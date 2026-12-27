import assert from 'node:assert/strict';
import { chipIllustration } from '../ui/icons';

const all = (['android', 'ios'] as const).flatMap((p) =>
  (['card', 'passport'] as const).map((d) => chipIllustration(p, d))
);

test('the chip illustration only uses the theme colours, so dark mode follows', () => {
  for (const xml of all) {
    assert.match(xml, /^<svg viewBox="0 0 240 150"/);
    assert.doesNotMatch(xml, /#[0-9a-f]{3,6}\b/i);
    assert.match(xml, /var\(--vn-acc\)/);
  }
});

test('the reader is in the middle of an Android phone and at the top of an iPhone', () => {
  assert.match(chipIllustration('android', 'card'), /cx="120" cy="80" r="20"/);
  assert.match(chipIllustration('ios', 'card'), /cx="120" cy="68" r="12"/);
  assert.doesNotMatch(chipIllustration('ios', 'card'), /r="20"/);
});

test('a passport is drawn closed, with the chip symbol on its cover', () => {
  assert.match(chipIllustration('android', 'passport'), /r="3.6"/);
  assert.doesNotMatch(chipIllustration('android', 'card'), /r="3.6"/);
});
