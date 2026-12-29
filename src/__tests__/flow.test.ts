import assert from 'node:assert/strict';
import {
  afterChip,
  chipEntry,
  exitsFromHere,
  firstScreen,
  nextAfter,
  nfcPolicy,
  path,
  share,
  wantsChipStep,
} from '../core/flow';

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

test('the chip step sits after the document photos, and never for the paper CNI', () => {
  const chipOn = { showWelcome: false, selfie: true, chip: true };
  assert.deepEqual(
    path({ ...chipOn, documentType: 'passport', doc: 'passport' }),
    ['prepare', 'front', 'chip', 'selfiePrep', 'selfie', 'sending']
  );
  assert.ok(
    path({ ...chipOn, doc: 'cni' })
      .join()
      .includes('flip,back,chip')
  );
  assert.ok(!path({ ...chipOn, doc: 'cni_old' }).includes('chip'));
  assert.ok(!path({ ...chipOn, chip: false, doc: 'cni' }).includes('chip'));
});

test('a confirmed document photo leads to the chip step when it is on', () => {
  assert.equal(nextAfter('front', 'passport', true, true), 'chip');
  assert.equal(nextAfter('front', 'cni', true, true), 'flip');
  assert.equal(nextAfter('back', 'cni', true, true), 'chip');
  assert.equal(nextAfter('front', 'cni_old', true, true), 'selfiePrep');
  assert.equal(nextAfter('front', 'passport', false, true), 'chip');
  assert.equal(nextAfter('selfie', 'passport', true, true), 'send');
  assert.equal(nextAfter('front', 'passport', true), 'selfiePrep');
  assert.equal(afterChip(true), 'selfiePrep');
  assert.equal(afterChip(false), 'send');
});

test('nfc: true is optional, nothing is off', () => {
  assert.equal(nfcPolicy(true), 'optional');
  assert.equal(nfcPolicy(false), 'off');
  assert.equal(nfcPolicy(undefined), 'off');
  assert.equal(nfcPolicy('required'), 'required');
});

test('the chip step is skipped on a phone with no reader, unless required', () => {
  assert.equal(wantsChipStep('optional', 'unavailable'), false);
  assert.equal(wantsChipStep('optional', 'disabled'), true);
  assert.equal(wantsChipStep('optional', null), true);
  assert.equal(wantsChipStep('required', 'unavailable'), true);
  assert.equal(wantsChipStep('off', 'ready'), false);
});

test('the chip step opens on reading, turning NFC on, or the dead end', () => {
  assert.equal(chipEntry('optional', 'ready'), 'read');
  assert.equal(chipEntry('optional', 'disabled'), 'enable');
  assert.equal(chipEntry('required', 'disabled'), 'enable');
  assert.equal(chipEntry('optional', 'unavailable'), 'skip');
  assert.equal(chipEntry('required', 'unavailable'), 'blocked');
});

test('the first screen offers close only when the app can take it', () => {
  const first = { overlay: false, history: 0, onExit: true };
  assert.equal(path(base)[0], 'welcome');
  assert.equal(exitsFromHere(first), true, 'close where later pages have back');
  assert.equal(
    exitsFromHere({ ...first, history: 1 }),
    false,
    'the next page has back instead'
  );
  assert.equal(
    path({ ...base, showWelcome: false })[0],
    'document',
    'without the welcome, the documents are the first page'
  );
  assert.equal(exitsFromHere(first), true);
  assert.equal(
    exitsFromHere({ ...first, overlay: true }),
    false,
    'overlays unchanged'
  );
  assert.equal(
    exitsFromHere({ ...first, onExit: false }),
    false,
    'nothing to close to without onExit'
  );
});
