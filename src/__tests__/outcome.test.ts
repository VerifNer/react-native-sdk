import assert from 'node:assert/strict';
import { failureFor, precheckMessage } from '../core/outcome';
import { t } from '../i18n';

test('every API error says what to do next', () => {
  assert.equal(failureFor('unreadable').retry, 'retake');
  assert.equal(failureFor('not_an_image').retry, 'retake');
  assert.equal(failureFor('session_expired').retry, null);
  assert.equal(failureFor('session_completed').title, 'errExpiredTitle');
  assert.equal(failureFor('insufficient_balance').title, 'errUnavailableTitle');
  assert.equal(failureFor('network').retry, 'send');
  assert.equal(failureFor('camera_denied').retry, 'camera');
  assert.equal(failureFor('rate_limited').title, 'errFailedTitle');
  assert.equal(
    failureFor('business_verification_required').title,
    'errUnavailableTitle'
  );
});

test('a service still busy after the waits keeps the photos for another try', () => {
  const f = failureFor('service_busy');
  assert.equal(f.text, 'errBusy');
  assert.equal(f.retry, 'send');
});

test('the wrong side reads differently for each side', () => {
  assert.equal(precheckMessage('wrong_side', 'front'), 'pcWrongFront');
  assert.equal(precheckMessage('wrong_side', 'back'), 'pcWrongBack');
  assert.equal(precheckMessage('glare', 'front'), 'pcGlare');
});

test('French and English both say something', () => {
  for (const code of [
    'unreadable',
    'session_expired',
    'insufficient_balance',
    'service_busy',
    'network',
    'camera_denied',
    'capture_failed',
    'file_unreadable',
    'whatever',
  ]) {
    const f = failureFor(code);
    for (const lang of ['fr', 'en'] as const) {
      assert.ok(t(lang, f.title).length > 0);
      assert.ok(t(lang, f.text).length > 0);
    }
  }
});
