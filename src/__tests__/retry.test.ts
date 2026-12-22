import assert from 'node:assert/strict';
import { BUSY_ATTEMPTS, nextStep } from '../core/retry';

test('a 4xx is final: the person must act', () => {
  assert.deepEqual(nextStep(422, 1), { retry: false });
  assert.deepEqual(nextStep(402, 1), { retry: false });
});

test('a dropped connection or a 5xx is retried with a doubling wait', () => {
  assert.deepEqual(nextStep(null, 1), {
    retry: true,
    reason: 'network',
    waitMs: 1000,
  });
  assert.deepEqual(nextStep(500, 2), {
    retry: true,
    reason: 'network',
    waitMs: 2000,
  });
  assert.deepEqual(nextStep(502, 3), { retry: false });
});

test('a 503 busy is waited out for about 30 s, with jitter', () => {
  const low = nextStep(503, 1, { random: () => 0 });
  const high = nextStep(503, 1, { random: () => 1 });
  assert.ok(low.retry && low.reason === 'busy' && low.waitMs === 4000);
  assert.ok(high.retry && Math.round(high.waitMs) === 6000);
  // Five waits of about 5 s between six tries.
  assert.equal(nextStep(503, BUSY_ATTEMPTS - 1).retry, true);
  assert.deepEqual(nextStep(503, BUSY_ATTEMPTS), { retry: false });
});
