import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failureFor, precheckMessage } from '../src/core/outcome';
import { t } from '../src/i18n';

test('every API error says what to do next', () => {
  assert.equal(failureFor('unreadable').retry, 'retake');
  assert.equal(failureFor('not_an_image').retry, 'retake');
  assert.equal(failureFor('session_expired').retry, null);
  assert.equal(failureFor('session_completed').title, 'errExpiredTitle');
  assert.equal(failureFor('insufficient_balance').title, 'errUnavailableTitle');
  assert.equal(failureFor('network').retry, 'send');
  assert.equal(failureFor('camera_denied').retry, 'camera');
  assert.equal(failureFor('rate_limited').title, 'errFailedTitle');
});

test('the wrong side reads differently for each side', () => {
  assert.equal(precheckMessage('wrong_side', 'front'), 'pcWrongFront');
  assert.equal(precheckMessage('wrong_side', 'back'), 'pcWrongBack');
  assert.equal(precheckMessage('glare', 'front'), 'pcGlare');
});

test('French and English both say something', () => {
  for (const code of ['unreadable', 'session_expired', 'insufficient_balance', 'network', 'camera_denied', 'capture_failed', 'file_unreadable', 'whatever']) {
    const f = failureFor(code);
    for (const lang of ['fr', 'en'] as const) {
      assert.ok(t(lang, f.title).length > 0);
      assert.ok(t(lang, f.text).length > 0);
    }
  }
});
