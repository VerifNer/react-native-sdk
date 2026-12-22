// When an upload is tried again, as in @verifner/web's upload.ts: a 4xx is
// final (the person must act), a dropped connection or a 5xx is retried a few
// times, and a 503 (the service is busy, the session is still open) is waited
// out for about 30 s, since waiting is all there is to do.

export type RetryReason = 'network' | 'busy';

/** Tries after a dropped connection or a 5xx other than 503. */
export const NETWORK_ATTEMPTS = 3;
/** Tries while the API answers 503 busy: about 30 s of waiting in all. */
export const BUSY_ATTEMPTS = 6;
/** The API's Retry-After. */
export const BUSY_WAIT_MS = 5000;

export type Step =
  { retry: false } | { retry: true; reason: RetryReason; waitMs: number };

/**
 * What to do after try `attempt` (1-based) ended with `status`, or null for a
 * network error: hand back the response, or wait `waitMs` and try again.
 */
export function nextStep(
  status: number | null,
  attempt: number,
  o: {
    networkAttempts?: number;
    busyAttempts?: number;
    networkDelayMs?: number;
    busyWaitMs?: number;
    random?: () => number;
  } = {}
): Step {
  if (status !== null && status < 500) return { retry: false };
  if (status === 503) {
    // Spread the clients that were refused together, so they do not all come back at once.
    const jitter = 0.8 + (o.random ?? Math.random)() * 0.4;
    return attempt < (o.busyAttempts ?? BUSY_ATTEMPTS)
      ? {
          retry: true,
          reason: 'busy',
          waitMs: (o.busyWaitMs ?? BUSY_WAIT_MS) * jitter,
        }
      : { retry: false };
  }
  return attempt < (o.networkAttempts ?? NETWORK_ATTEMPTS)
    ? {
        retry: true,
        reason: 'network',
        waitMs: (o.networkDelayMs ?? 1000) * 2 ** (attempt - 1),
      }
    : { retry: false };
}
