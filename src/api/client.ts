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
  /** Origin of the VerifNer API, e.g. https://api.verifner.com */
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
  timeoutMs?: number;
  /** First wait after a network failure, doubled each time (default 1000 ms). */
  retryDelayMs?: number;
  /** Wait after a 503, give or take 20 % (default 5000 ms). */
  busyWaitMs?: number;
}

export type VerifyOutcome =
  | { ok: true; result: VerificationResult }
  | { ok: false; status: number; error: ApiError };

/** The API gives its MRZ reader a few seconds; past this the person types the key. */
export const MRZ_KEY_TIMEOUT_MS = 10_000;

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

export interface Client {
  session(): Promise<ClientSession>;
  precheck(
    image: ImageFile | string,
    document: 'cni' | 'cni_old' | 'passport',
    side: 'front' | 'back'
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

export function createClient(o: ClientOptions): Client {
  const api = o.apiUrl.replace(/\/$/, '');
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
      throw Object.assign(
        new Error(body?.error?.message ?? `HTTP ${r.status}`),
        { code: body?.error?.code ?? `http_${r.status}`, status: r.status }
      );
    }
    return (await r.json()) as ClientSession;
  }

  async function precheck(
    image: ImageFile | string,
    document: 'cni' | 'cni_old' | 'passport',
    side: 'front' | 'back'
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
      xhr.timeout = u.timeoutMs ?? 60_000;
      xhr.setRequestHeader('authorization', auth);
      if (xhr.upload) {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable && e.total > 0)
            u.onProgress?.(e.loaded / e.total);
        };
      }
      xhr.onload = () => {
        let body: unknown = null;
        try {
          body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        } catch {
          body = null;
        }
        resolve({ status: xhr.status, body });
      };
      xhr.onerror = () => reject(new NetworkError());
      xhr.ontimeout = () => reject(new NetworkError('timeout'));
      xhr.send(form);
    });
  }

  async function verify(
    files: UploadFiles,
    u: UploadOptions = {}
  ): Promise<VerifyOutcome> {
    let last: { status: number; body: unknown } | null = null;
    for (let i = 1; ; i++) {
      try {
        last = await once(files, u);
      } catch {
        last = null;
      }
      const step = nextStep(last ? last.status : null, i, {
        networkAttempts: u.attempts,
        busyAttempts: u.busyAttempts,
        networkDelayMs: u.retryDelayMs,
        busyWaitMs: u.busyWaitMs,
      });
      if (!step.retry) break;
      u.onRetry?.(i, step.reason);
      await new Promise<void>((res) => setTimeout(res, step.waitMs));
    }
    if (!last) throw new NetworkError();
    if (last.status === 201 || last.status === 200)
      return { ok: true, result: last.body as VerificationResult };
    const err = (last.body as { error?: ApiError } | null)?.error;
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
