import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { WELCOME_ILLUSTRATION } from '../ui/icons';
import { welcomeTop } from '../ui/kit';

test('without branding the welcome shows the illustration, not the mark', () => {
  assert.deepEqual(welcomeTop(undefined, undefined), { kind: 'illustration' });
  assert.deepEqual(welcomeTop(null, '  '), { kind: 'illustration' });
});

test("a branding keeps its place: its logo, else its app name's initial", () => {
  assert.deepEqual(welcomeTop('https://cdn.example/logo.png', 'Nafa'), {
    kind: 'logo',
    uri: 'https://cdn.example/logo.png',
  });
  assert.deepEqual(welcomeTop(null, ' nafa'), {
    kind: 'initial',
    letter: 'N',
  });
});

test('the welcome illustration is the shared drawing, in the theme colours', () => {
  // The same bytes in the Swift, Flutter and React Native SDKs.
  assert.equal(
    createHash('sha256').update(WELCOME_ILLUSTRATION).digest('hex'),
    'e24ded5b27b501a2398765f543cf35263c4bb57c86123bbff1cb4e2015f5cd9a'
  );
  assert.match(WELCOME_ILLUSTRATION, /^<svg viewBox="0 0 240 150"/);
  assert.doesNotMatch(WELCOME_ILLUSTRATION, /#[0-9a-f]{3,6}\b/i);
  assert.match(WELCOME_ILLUSTRATION, /aria-hidden="true"/);
});
