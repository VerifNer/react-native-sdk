// The three client-token calls, usable without the UI. The app never holds a
// secret: its server opened the session with the secret key and passed the
// app `{ id, client_token }` (15 minutes, single use).
//
//   const vn = createClient({ apiUrl, sessionId, clientToken });
//   const s = await vn.session();                       // mode, status, branding
//   const r = await vn.verify({ front, back, selfie });  // 201 → result
//
// Same behaviour as @verifner/web: uploads retry on 5xx and dropped
// connections, wait out a busy service (503) for about 30 s (a 4xx is final,
// the person must act), and the photo check is advice that answers null on
// any failure.
import type {
  ApiError,
  ClientSession,
  ImageFile,
  PrecheckIssue,
  VerificationResult,
} from './types';
import { nextStep, type RetryReason } from '../core/retry';
import { checkMrzKey, type MrzKey } from '../nfc/mrzKey';
import type { ChipData } from '../nfc/reader';
import { MIN_FRAMES, type LivenessBurst } from '../core/liveness';

export interface ClientOptions {
  /**
   * Origin of the VerifNer API, e.g. https://api.verifner.com. A release
   * build accepts `https://` only; `http://` works in development builds
   * (`__DEV__`), for a local API.
   */
  apiUrl: string;
  sessionId: string;
  clientToken: string;
  /** For tests. */
  fetch?: typeof fetch;
  /** For tests. */
  xhr?: () => XMLHttpRequest;
}

export type UploadFiles = {
  front: ImageFile | string;
  back?: ImageFile | string | undefined;
  selfie?: ImageFile | string | undefined;
  /** The document's chip, read over NFC (`readChip`): sent as the `chip` field. */
  chip?: ChipData | undefined;
  /**
   * The head-turn challenge after the selfie and the frames taken meanwhile:
   * sent as the `liveness` field when there is a selfie and at least three
   * frames, so the API adds its liveness check.
   */
  liveness?: LivenessBurst | undefined;
};

export interface UploadOptions {
  onProgress?: (fraction: number) => void;
  /** Before each new try: `busy` while the service answers 503, `network` otherwise. */
  onRetry?: (attempt: number, reason: RetryReason) => void;
  /** Total tries on 5xx other than 503 and network failures (default 3). */
  attempts?: number;
  /** Total tries while the service answers 503 busy (default 6, about 30 s). */
  busyAttempts?: number;
  /**
   * How long the upload may send nothing before it is given up (default
   * 30 s). A slow upload that keeps moving is never cut, whatever its length.
   */
  timeoutMs?: number;
  /**
   * Once everything is sent, how long to wait for the answer. Default none:
   * "sent" means handed to the phone's network stack, which on a slow link
   * may hold much of the upload for a while yet, so only `maxUploadMs` applies.
   */
  responseTimeoutMs?: number;
  /** The most one try may take, sending and answer together (default 5 min). */
  maxUploadMs?: number;
  /** First wait after a network failure, doubled each time (default 1000 ms). */
  retryDelayMs?: number;
  /** Wait after a 503, give or take 20 % (default 5000 ms). */
  busyWaitMs?: number;
  /**
   * Stops the upload and any retry still to come: `verify` then rejects with
   * an error named `AbortError`. The flow aborts when it unmounts.
   */
  signal?: AbortSignal;
}

export interface PrecheckOptions {
  /** Called when the answer is given up after `PRECHECK_TIMEOUT_MS`: the link is slow. */
  onTimeout?: () => void;
}

export type VerifyOutcome =
  /**
   * `result` is null when the photos went through but the answer was lost: a
   * try failed on the network, and the next one found the session already
   * completed. Your server has the verdict (webhook, GET /v1/sessions/:id).
   */
  | { ok: true; result: VerificationResult | null }
  | { ok: false; status: number; error: ApiError };

/** The API gives its MRZ reader a few seconds; past this the person types the key. */
export const MRZ_KEY_TIMEOUT_MS = 10_000;

/** An upload that sends nothing for this long is given up. */
export const UPLOAD_STALL_MS = 30_000;
/** One try never takes longer than this, however slowly it moves. */
export const UPLOAD_MAX_MS = 5 * 60_000;

/** Past this the person has likely decided anyway; the answer would only distract. */
export const PRECHECK_TIMEOUT_MS = 7000;

const ISSUES: PrecheckIssue[] = [
  'not_a_document',
  'wrong_side',
  'cut_off',
  'obstructed',
  'glare',
  'illegible',
];

/** Thrown when the API cannot be reached after every retry. */
export class NetworkError extends Error {
  readonly code = 'network';
  constructor(message = 'network') {
    super(message);
    this.name = 'NetworkError';
  }
}

/** Thrown by `session()` when the API answers with an error. */
export class VerifNerApiError extends Error {
  /** The API's error code, e.g. `session_expired`, or `http_<status>` when it gave none. */
  readonly code: string;
  readonly status: number;
  constructor(code: string, status: number, message: string) {
    super(message);
    this.name = 'VerifNerApiError';
    this.code = code;
    this.status = status;
  }
}

const abortError = () =>
  Object.assign(new Error('The upload was aborted'), { name: 'AbortError' });

export interface Client {
  session(): Promise<ClientSession>;
  precheck(
    image: ImageFile | string,
    document: 'cni' | 'cni_old' | 'passport',
    side: 'front' | 'back',
    o?: PrecheckOptions
  ): Promise<PrecheckIssue | 'ok' | null>;
  verify(files: UploadFiles, o?: UploadOptions): Promise<VerifyOutcome>;
  /**
   * The chip access key read by the API from the photo that shows the MRZ
   * (the passport data page, the back of a card). Null when it could not be
   * read with certainty, or on any failure: ask the person instead.
   */
  mrzKey(image: ImageFile | string): Promise<MrzKey | null>;
}

const uriOf = (f: ImageFile | string) => (typeof f === 'string' ? f : f.uri);

/** The React Native form part for a local file. */
const filePart = (f: ImageFile | string, name: string) =>
  ({
    uri: uriOf(f),
    name: `${name}.jpg`,
    type: 'image/jpeg',
  }) as unknown as Blob;

/**
 * Why `url` may not carry photos, or null when it may. Photos of a document
 * and a face, and the client token, never travel unencrypted: a release build
 * talks to the API over HTTPS only. A development build may use `http://`,
 * for a local API on the computer or the network.
 */
export function insecureApiUrl(url: string, dev: boolean): string | null {
  if (/^https:\/\//i.test(url)) return null;
  if (dev && /^http:\/\//i.test(url)) return null;
  return dev
    ? 'apiUrl must start with https:// or http://'
    : 'apiUrl must start with https:// in a release build';
}

const isDev = () =>
  typeof __DEV__ !== 'undefined' && (__DEV__ as boolean) === true;

export function createClient(o: ClientOptions): Client {
  const api = o.apiUrl.replace(/\/$/, '');
  const refused = insecureApiUrl(api, isDev());
  if (refused) {
    // Every call fails the same way and nothing is sent: the flow shows its
    // session error, `onError` and headless callers get `insecure_api_url`.
    const err = () => new VerifNerApiError('insecure_api_url', 0, refused);
    return {
      session: () => Promise.reject(err()),
      verify: async () => ({
        ok: false,
        status: 0,
        error: { code: 'insecure_api_url', message: refused },
      }),
      precheck: async () => null,
      mrzKey: async () => null,
    };
  }
  const base = `${api}/v1/sessions/${encodeURIComponent(o.sessionId)}`;
  const auth = `Bearer ${o.clientToken}`;
  const doFetch = o.fetch ?? fetch;
  const newXhr = o.xhr ?? (() => new XMLHttpRequest());

  async function session(): Promise<ClientSession> {
    let r: Response;
    try {
      r = await doFetch(`${base}/client`, { headers: { authorization: auth } });
    } catch {
      throw new NetworkError();
    }
    if (!r.ok) {
      const body = (await r.json().catch(() => null)) as {
        error?: ApiError;
      } | null;
      throw new VerifNerApiError(
        body?.error?.code ?? `http_${r.status}`,
        r.status,
        body?.error?.message ?? `HTTP ${r.status}`
      );
    }
    return (await r.json()) as ClientSession;
  }

  async function precheck(
    image: ImageFile | string,
    document: 'cni' | 'cni_old' | 'passport',
    side: 'front' | 'back',
    po: PrecheckOptions = {}
  ): Promise<PrecheckIssue | 'ok' | null> {
    const form = new FormData();
    form.append('image', filePart(image, side));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), PRECHECK_TIMEOUT_MS);
    try {
      const r = await doFetch(
        `${base}/precheck?document=${encodeURIComponent(document)}&side=${side}`,
        {
          method: 'POST',
          headers: { authorization: auth },
          body: form,
          signal: ctrl.signal,
        }
      );
      if (!r.ok) return null;
      const body = (await r.json()) as { issue?: unknown; checked?: unknown };
      if (body.checked !== true) return null;
      if (body.issue === null) return 'ok';
      return ISSUES.includes(body.issue as PrecheckIssue)
        ? (body.issue as PrecheckIssue)
        : null;
    } catch {
      if (ctrl.signal.aborted) po.onTimeout?.();
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function once(
    files: UploadFiles,
    u: UploadOptions
  ): Promise<{ status: number; body: unknown }> {
    return new Promise((resolve, reject) => {
      if (u.signal?.aborted) return reject(abortError());
      const form = new FormData();
      for (const k of ['front', 'back', 'selfie'] as const) {
        const f = files[k];
        if (f) form.append(k, filePart(f, k));
      }
      if (files.chip) {
        const { sod, dg1, dg2 } = files.chip;
        form.append(
          'chip',
          JSON.stringify({ sod, dg1, ...(dg2 ? { dg2 } : {}) })
        );
      }
      if (
        files.selfie &&
        files.liveness &&
        files.liveness.frames.length >= MIN_FRAMES
      )
        form.append('liveness', JSON.stringify(files.liveness));
      const xhr = newXhr();
      xhr.open('POST', `${base}/verify`);
      xhr.setRequestHeader('authorization', auth);
      // No fixed total: on a slow link a whole upload can take minutes and
      // still be fine. Give up when nothing has been sent for `stall`, or
      // past `max`. Once the progress says everything is sent, only `max`
      // counts (or `responseTimeoutMs` when given): the bytes may still sit in
      // the phone's buffers, and giving up then sends them all again.
      xhr.timeout = 0;
      const stall = u.timeoutMs ?? UPLOAD_STALL_MS;
      const answer = u.responseTimeoutMs;
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const settle = (then: () => void) => {
        if (settled) return;
        settled = true;
        if (timer !== undefined) clearTimeout(timer);
        clearTimeout(cap);
        u.signal?.removeEventListener('abort', onAbort);
        then();
      };
      const onAbort = () =>
        settle(() => {
          xhr.abort();
          reject(abortError());
        });
      u.signal?.addEventListener('abort', onAbort);
      const giveUp = () =>
        settle(() => {
          xhr.abort();
          reject(new NetworkError('timeout'));
        });
      const arm = (ms: number | undefined) => {
        if (settled) return;
        if (timer !== undefined) clearTimeout(timer);
        timer = ms === undefined ? undefined : setTimeout(giveUp, ms);
      };
      const cap = setTimeout(giveUp, u.maxUploadMs ?? UPLOAD_MAX_MS);
      if (xhr.upload) {
        arm(stall);
        xhr.upload.onprogress = (e) => {
          const known = e.lengthComputable && e.total > 0;
          if (known) u.onProgress?.(e.loaded / e.total);
          arm(known && e.loaded >= e.total ? answer : stall);
        };
      } else {
        // No progress to watch: only `max`, or the answer delay when given.
        arm(answer);
      }
      xhr.onload = () =>
        settle(() => {
          let body: unknown = null;
          try {
            body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
          } catch {
            body = null;
          }
          resolve({ status: xhr.status, body });
        });
      xhr.onerror = () => settle(() => reject(new NetworkError()));
      xhr.ontimeout = giveUp;
      xhr.send(form);
    });
  }

  async function verify(
    files: UploadFiles,
    u: UploadOptions = {}
  ): Promise<VerifyOutcome> {
    let last: { status: number; body: unknown } | null = null;
    // A try that ended without a clear answer (dropped, timed out, a 5xx
    // other than busy) may still have reached the API.
    let uncertain = false;
    for (let i = 1; ; i++) {
      try {
        last = await once(files, u);
      } catch (e) {
        if (u.signal?.aborted) throw e;
        last = null;
      }
      const step = nextStep(last ? last.status : null, i, {
        networkAttempts: u.attempts,
        busyAttempts: u.busyAttempts,
        networkDelayMs: u.retryDelayMs,
        busyWaitMs: u.busyWaitMs,
      });
      if (!step.retry) break;
      if (step.reason === 'network') uncertain = true;
      u.onRetry?.(i, step.reason);
      await new Promise<void>((res) => {
        if (u.signal?.aborted) return res();
        const t = setTimeout(res, step.waitMs);
        u.signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(t);
            res();
          },
          { once: true }
        );
      });
      if (u.signal?.aborted) throw abortError();
    }
    if (!last) throw new NetworkError();
    if (last.status === 201 || last.status === 200)
      return { ok: true, result: last.body as VerificationResult };
    const err = (last.body as { error?: ApiError } | null)?.error;
    // The earlier try went through and only its answer was lost: the photos
    // are in, which is what the person needs to hear.
    if (uncertain && last.status === 409 && err?.code === 'session_completed')
      return { ok: true, result: null };
    return {
      ok: false,
      status: last.status,
      error: {
        code: err?.code ?? `http_${last.status}`,
        message: err?.message ?? `HTTP ${last.status}`,
      },
    };
  }

  async function mrzKey(image: ImageFile | string): Promise<MrzKey | null> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), MRZ_KEY_TIMEOUT_MS);
    try {
      const form = new FormData();
      form.append('image', filePart(image, 'document'));
      const r = await doFetch(`${base}/mrz`, {
        method: 'POST',
        headers: { authorization: auth },
        body: form,
        signal: ctl.signal,
      });
      if (!r.ok) return null;
      const k = ((await r.json()) as { key?: Record<string, unknown> | null })
        .key;
      if (!k) return null;
      return checkMrzKey({
        documentNumber: String(k.document_number),
        dateOfBirth: String(k.date_of_birth),
        dateOfExpiry: String(k.date_of_expiry),
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return { session, precheck, verify, mrzKey };
}
