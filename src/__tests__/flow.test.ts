import assert from 'node:assert/strict';
import { firstScreen, nextAfter, path, share } from '../core/flow';

const base = {
  showWelcome: true,
  documentType: undefined,
  doc: 'cni' as const,
  selfie: true,
};

test('a CNI with a selfie goes through every screen', () => {
  assert.deepEqual(path(base), [
    'welcome',
    'document',
    'prepare',
    'front',
    'flip',
    'back',
    'selfiePrep',
    'selfie',
    'sending',
  ]);
});

test('a passport asked for skips the picker and the back', () => {
  assert.deepEqual(
    path({ ...base, documentType: 'passport', doc: 'passport' }),
    ['welcome', 'prepare', 'front', 'selfiePrep', 'selfie', 'sending']
  );
});

test('the paper card has one side; no selfie, no welcome', () => {
  assert.deepEqual(
    path({ ...base, doc: 'cni_old', selfie: false, showWelcome: false }),
    ['document', 'prepare', 'front', 'sending']
  );
});

test('the progress share runs from 0 to 100', () => {
  assert.equal(share(base, 'welcome'), 0);
  assert.equal(share(base, 'sending'), 100);
  assert.equal(share(base, 'front'), 38);
});

test('after each photo', () => {
  assert.equal(nextAfter('front', 'cni', true), 'flip');
  assert.equal(nextAfter('back', 'cni', true), 'selfiePrep');
  assert.equal(nextAfter('front', 'passport', true), 'selfiePrep');
  assert.equal(nextAfter('front', 'passport', false), 'send');
  assert.equal(nextAfter('selfie', 'cni', true), 'send');
  assert.equal(firstScreen('passport'), 'prepare');
  assert.equal(firstScreen('cni'), 'document');
  assert.equal(firstScreen(undefined), 'document');
});
