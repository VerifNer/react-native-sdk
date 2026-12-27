import assert from 'node:assert/strict';
import {
  createClient,
  insecureApiUrl,
  NetworkError,
  PRECHECK_TIMEOUT_MS,
  VerifNerApiError,
} from '../api/client';

const base = {
  apiUrl: 'https://api.example.com/',
  sessionId: 'ses_abc',
  clientToken: 'vn_ct_tok',
};

/** React Native's FormData typings lack `keys`; Node's FormData has it. */
const fields = (f: FormData) => [
  ...(f as unknown as { keys(): Iterable<string> }).keys(),
];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** A scripted XMLHttpRequest: each send answers with the next step. */
type Fake = {
  upload: {
    onprogress:
      | null
      | ((e: {
          lengthComputable: boolean;
          loaded: number;
          total: number;
        }) => void);
  };
  onload: null | (() => void);
  status: number;
  responseText: string;
  aborted: boolean;
};

function fakeXhr(
  steps: (
    | { status: number; body: unknown }
    | 'network'
    | 'timeout'
    /** The test drives this request itself: progress, answer, or nothing. */
    | { drive: (x: Fake) => void }
  )[]
) {
  const sent: {
    url: string;
    headers: Record<string, string>;
    form: FormData;
  }[] = [];
  const factory = () => {
    const x = {
      upload: {
        onprogress: null as
          | null
          | ((e: {
              lengthComputable: boolean;
              loaded: number;
              total: number;
            }) => void),
      },
      onload: null as null | (() => void),
      onerror: null as null | (() => void),
      ontimeout: null as null | (() => void),
      timeout: 0,
      aborted: false,
      abort() {
        x.aborted = true;
      },
      status: 0,
      responseText: '',
      url: '',
      headers: {} as Record<string, string>,
      open(_m: string, url: string) {
        x.url = url;
      },
      setRequestHeader(k: string, v: string) {
        x.headers[k] = v;
      },
      send(form: FormData) {
        sent.push({ url: x.url, headers: x.headers, form });
        const step = steps.shift();
        setImmediate(() => {
          if (step && typeof step === 'object' && 'drive' in step)
            return step.drive(x as unknown as Fake);
          if (step === 'network') return x.onerror?.();
          if (step === 'timeout') return x.ontimeout?.();
          if (!step) throw new Error('unexpected request');
          x.upload.onprogress?.({
            lengthComputable: true,
            loaded: 50,
            total: 100,
          });
          x.upload.onprogress?.({
            lengthComputable: true,
            loaded: 100,
            total: 100,
          });
          x.status = step.status;
          x.responseText = JSON.stringify(step.body);
          x.onload?.();
        });
      },
    };
    return x as unknown as XMLHttpRequest;
  };
  return { factory, sent };
}

const result = {
  id: 'vrf_abcdef',
  verdict: 'verified',
  score: 0.97,
  document_type: 'cni',
  latency_ms: 4200,
  created_at: '2026-10-02T10:00:00.000Z',
};

test('session() reads the client view with the client token', async () => {
  let seen: { url: string; auth: string | null } | null = null;
  const vn = createClient({
    ...base,
    fetch: (async (url: string, init: RequestInit) => {
      seen = { url, auth: new Headers(init.headers).get('authorization') };
      return json(200, {
        id: 'ses_abc',
        mode: 'test',
        status: 'pending',
        document_type: null,
        expires_at: '2026-10-02T10:15:00.000Z',
        training: false,
        branding: null,
      });
    }) as typeof fetch,
  });
  const s = await vn.session();
  assert.equal(s.mode, 'test');
  assert.deepEqual(seen, {
    url: 'https://api.example.com/v1/sessions/ses_abc/client',
    auth: 'Bearer vn_ct_tok',
  });
});

test('session() surfaces the API error code, and a dropped connection as NetworkError', async () => {
  const bad = createClient({
    ...base,
    fetch: (async () =>
      json(401, {
        error: {
          code: 'unauthorized',
          message: 'Unknown session or bad client token',
        },
      })) as typeof fetch,
  });
  await assert.rejects(
    bad.session(),
    (e) =>
      e instanceof VerifNerApiError &&
      e.code === 'unauthorized' &&
      e.status === 401
  );
  const down = createClient({
    ...base,
    fetch: (async () => {
      throw new TypeError('Network request failed');
    }) as typeof fetch,
  });
  await assert.rejects(down.session(), NetworkError);
});

test('precheck() maps the answer: ok, an issue, or null for anything else', async () => {
  const answer = (status: number, body: unknown) =>
    createClient({
      ...base,
      fetch: (async () => json(status, body)) as typeof fetch,
    });
  assert.equal(
    await answer(200, { issue: null, checked: true }).precheck(
      'file:///f.jpg',
      'cni',
      'front'
    ),
    'ok'
  );
  assert.equal(
    await answer(200, { issue: 'wrong_side', checked: true }).precheck(
      'file:///f.jpg',
      'cni',
      'front'
    ),
    'wrong_side'
  );
  assert.equal(
    await answer(200, { issue: null, checked: false }).precheck(
      'file:///f.jpg',
      'cni',
      'front'
    ),
    null
  );
  assert.equal(
    await answer(200, { issue: 'something_new', checked: true }).precheck(
      'file:///f.jpg',
      'cni',
      'front'
    ),
    null
  );
  assert.equal(
    await answer(429, { error: { code: 'rate_limited' } }).precheck(
      'file:///f.jpg',
      'cni',
      'front'
    ),
    null
  );
  const throws = createClient({
    ...base,
    fetch: (async () => {
      throw new Error('offline');
    }) as typeof fetch,
  });
  assert.equal(await throws.precheck('file:///f.jpg', 'cni', 'front'), null);
});

test('precheck() names the document and side in the query', async () => {
  let url = '';
  const vn = createClient({
    ...base,
    fetch: (async (u: string) => {
      url = u;
      return json(200, { issue: null, checked: true });
    }) as typeof fetch,
  });
  await vn.precheck(
    { uri: 'file:///b.jpg', width: 10, height: 10 },
    'cni_old',
    'back'
  );
  assert.equal(
    url,
    'https://api.example.com/v1/sessions/ses_abc/precheck?document=cni_old&side=back'
  );
});

test('verify() uploads front, back and selfie and returns the result on 201', async () => {
  const x = fakeXhr([{ status: 201, body: result }]);
  const progress: number[] = [];
  const vn = createClient({ ...base, xhr: x.factory });
  const out = await vn.verify(
    {
      front: 'file:///front.jpg',
      back: 'file:///back.jpg',
      selfie: 'file:///selfie.jpg',
    },
    { onProgress: (f) => progress.push(f) }
  );
  assert.deepEqual(out, { ok: true, result });
  assert.deepEqual(progress, [0.5, 1]);
  assert.equal(x.sent.length, 1);
  assert.equal(
    x.sent[0]!.url,
    'https://api.example.com/v1/sessions/ses_abc/verify'
  );
  assert.equal(x.sent[0]!.headers.authorization, 'Bearer vn_ct_tok');
  assert.deepEqual(fields(x.sent[0]!.form), ['front', 'back', 'selfie']);
});

test('verify() retries 5xx and dropped connections, then succeeds', async () => {
  const x = fakeXhr([
    { status: 502, body: null },
    'network',
    { status: 201, body: result },
  ]);
  const retries: number[] = [];
  const out = await createClient({ ...base, xhr: x.factory }).verify(
    { front: 'file:///f.jpg' },
    { retryDelayMs: 1, onRetry: (n) => retries.push(n) }
  );
  assert.equal(out.ok, true);
  assert.deepEqual(retries, [1, 2]);
  assert.deepEqual(fields(x.sent[0]!.form), ['front']);
});

test('verify() sends the liveness burst with a selfie and at least three frames', async () => {
  const x = fakeXhr([
    { status: 201, body: result },
    { status: 201, body: result },
    { status: 201, body: result },
  ]);
  const client = createClient({ ...base, xhr: x.factory });
  const burst = {
    challenge: ['left', 'right'] as const,
    frames: ['a', 'b', 'c'],
  };
  await client.verify({
    front: 'file:///f.jpg',
    selfie: 'file:///s.jpg',
    liveness: { challenge: [...burst.challenge], frames: burst.frames },
  });
  assert.deepEqual(fields(x.sent[0]!.form), ['front', 'selfie', 'liveness']);
  // Too few frames, or no selfie to measure them against: left out.
  await client.verify({
    front: 'file:///f.jpg',
    selfie: 'file:///s.jpg',
    liveness: { challenge: ['left', 'right'], frames: ['a', 'b'] },
  });
  assert.deepEqual(fields(x.sent[1]!.form), ['front', 'selfie']);
  await client.verify({
    front: 'file:///f.jpg',
    liveness: { challenge: ['left', 'right'], frames: burst.frames },
  });
  assert.deepEqual(fields(x.sent[2]!.form), ['front']);
});

test('verify() waits out a busy service (503) and says so', async () => {
  const x = fakeXhr([
    { status: 503, body: { error: { code: 'service_busy', message: 'busy' } } },
    { status: 503, body: { error: { code: 'service_busy', message: 'busy' } } },
    { status: 201, body: result },
  ]);
  const retries: string[] = [];
  const out = await createClient({ ...base, xhr: x.factory }).verify(
    { front: 'file:///f.jpg' },
    { busyWaitMs: 1, onRetry: (n, why) => retries.push(`${n}:${why}`) }
  );
  assert.equal(out.ok, true);
  assert.deepEqual(retries, ['1:busy', '2:busy']);
});

test('verify() never retries a 4xx: the person must act', async () => {
  const x = fakeXhr([
    {
      status: 422,
      body: {
        error: { code: 'unreadable', message: 'front image too blurred' },
      },
    },
  ]);
  const out = await createClient({ ...base, xhr: x.factory }).verify(
    { front: 'file:///f.jpg' },
    { retryDelayMs: 1 }
  );
  assert.deepEqual(out, {
    ok: false,
    status: 422,
    error: { code: 'unreadable', message: 'front image too blurred' },
  });
  assert.equal(x.sent.length, 1);
});

test('verify() reports the last 5xx, or NetworkError when nothing got through', async () => {
  const fivexx = fakeXhr([
    { status: 500, body: null },
    { status: 503, body: { error: { code: 'internal', message: 'down' } } },
  ]);
  const out = await createClient({ ...base, xhr: fivexx.factory }).verify(
    { front: 'file:///f.jpg' },
    { retryDelayMs: 1, attempts: 2, busyAttempts: 2, busyWaitMs: 1 }
  );
  assert.deepEqual(out, {
    ok: false,
    status: 503,
    error: { code: 'internal', message: 'down' },
  });
  const offline = fakeXhr(['network', 'timeout', 'network']);
  await assert.rejects(
    createClient({ ...base, xhr: offline.factory }).verify(
      { front: 'file:///f.jpg' },
      { retryDelayMs: 1 }
    ),
    NetworkError
  );
});

test('a session that already has a verification answers 409 session_completed', async () => {
  const x = fakeXhr([
    {
      status: 409,
      body: {
        error: {
          code: 'session_completed',
          message: 'This session already has a verification',
        },
      },
    },
  ]);
  const out = await createClient({ ...base, xhr: x.factory }).verify({
    front: 'file:///f.jpg',
  });
  assert.equal(out.ok, false);
  if (!out.ok) assert.equal(out.error.code, 'session_completed');
});

test('verify() sends the chip as one JSON field next to the photos', async () => {
  const x = fakeXhr([{ status: 201, body: result }]);
  const vn = createClient({ ...base, xhr: x.factory });
  await vn.verify({
    front: 'file:///f.jpg',
    chip: { sod: 'AQID', dg1: 'BAU=', dg2: 'Bg==', accessProtocol: 'PACE' },
  });
  const form = x.sent[0]!.form;
  assert.deepEqual(fields(form).sort(), ['chip', 'front']);
  assert.deepEqual(
    JSON.parse((form as unknown as { get(k: string): string }).get('chip')),
    { sod: 'AQID', dg1: 'BAU=', dg2: 'Bg==' }
  );
});

test('mrzKey() asks the API for the chip key and answers null on anything else', async () => {
  let seen: { url: string; method: string | undefined } | null = null;
  const answer = (r: Response | Error) =>
    createClient({
      ...base,
      fetch: (async (url: string, init: RequestInit) => {
        seen = { url, method: init.method };
        if (r instanceof Error) throw r;
        return r;
      }) as typeof fetch,
    }).mrzKey('file:///back.jpg');

  assert.deepEqual(
    await answer(
      json(200, {
        key: {
          document_number: 'L898902C3',
          date_of_birth: '740812',
          date_of_expiry: '120415',
        },
      })
    ),
    {
      documentNumber: 'L898902C3',
      dateOfBirth: '740812',
      dateOfExpiry: '120415',
    }
  );
  assert.deepEqual(seen, {
    url: 'https://api.example.com/v1/sessions/ses_abc/mrz',
    method: 'POST',
  });
  assert.equal(await answer(json(200, { key: null })), null);
  assert.equal(await answer(json(404, { error: { code: 'not_found' } })), null);
  assert.equal(await answer(new Error('offline')), null);
  // A key that is not in MRZ form is not passed on.
  assert.equal(
    await answer(
      json(200, {
        key: {
          document_number: 'x',
          date_of_birth: '1974',
          date_of_expiry: '',
        },
      })
    ),
    null
  );
});

const progress = (x: Fake, loaded: number, total = 100) =>
  x.upload.onprogress?.({ lengthComputable: true, loaded, total });
const answer = (x: Fake, status: number, body: unknown) => {
  x.status = status;
  x.responseText = JSON.stringify(body);
  x.onload?.();
};
const quick = {
  timeoutMs: 60,
  responseTimeoutMs: 80,
  maxUploadMs: 2000,
  retryDelayMs: 1,
};

test('verify() lets a slow upload finish as long as it keeps moving', async () => {
  const x = fakeXhr([
    {
      drive: (f) => {
        // 12 steps 30 ms apart: 360 ms in all, six times the stall delay.
        let n = 0;
        const t = setInterval(() => {
          n += 1;
          progress(f, n, 12);
          if (n === 12) {
            clearInterval(t);
            setTimeout(() => answer(f, 201, result), 40);
          }
        }, 30);
      },
    },
  ]);
  const out = await createClient({ ...base, xhr: x.factory }).verify(
    { front: 'file:///f.jpg' },
    { ...quick, attempts: 1 }
  );
  assert.deepEqual(out, { ok: true, result });
});

test('verify() gives up on an upload that stops sending', async () => {
  let fake: Fake | null = null;
  const x = fakeXhr([
    {
      drive: (f) => {
        fake = f;
        progress(f, 10);
      },
    },
  ]);
  const t0 = Date.now();
  await assert.rejects(
    createClient({ ...base, xhr: x.factory }).verify(
      { front: 'file:///f.jpg' },
      { ...quick, attempts: 1 }
    ),
    NetworkError
  );
  assert.ok(Date.now() - t0 < 1000, 'the stall delay, not the cap');
  assert.equal(fake!.aborted, true);
});

test('verify() waits for the answer once everything is sent, then gives up', async () => {
  const x = fakeXhr([{ drive: (f) => progress(f, 100) }]);
  const t0 = Date.now();
  await assert.rejects(
    createClient({ ...base, xhr: x.factory }).verify(
      { front: 'file:///f.jpg' },
      { ...quick, attempts: 1 }
    ),
    NetworkError
  );
  assert.ok(Date.now() - t0 >= 75, 'the answer delay, longer than the stall');
});

test('verify() never lets one try run past its cap', async () => {
  const x = fakeXhr([
    {
      drive: (f) => {
        let n = 0;
        const t = setInterval(() => {
          if (f.aborted) return clearInterval(t);
          progress(f, ++n, 1_000_000);
        }, 10);
      },
    },
  ]);
  await assert.rejects(
    createClient({ ...base, xhr: x.factory }).verify(
      { front: 'file:///f.jpg' },
      { ...quick, maxUploadMs: 150, attempts: 1 }
    ),
    NetworkError
  );
});

test('verify() takes "session completed" after a lost answer as sent', async () => {
  const done = {
    status: 409,
    body: {
      error: {
        code: 'session_completed',
        message: 'This session already has a verification',
      },
    },
  };
  const lost = fakeXhr(['network', done]);
  assert.deepEqual(
    await createClient({ ...base, xhr: lost.factory }).verify(
      { front: 'file:///f.jpg' },
      quick
    ),
    { ok: true, result: null }
  );
  // On a first try it is a real error: the session was used elsewhere.
  const first = fakeXhr([done]);
  const out = await createClient({ ...base, xhr: first.factory }).verify(
    { front: 'file:///f.jpg' },
    quick
  );
  assert.equal(out.ok, false);
  // After a busy 503 nothing was recorded, so it stays an error too.
  const busy = fakeXhr([
    { status: 503, body: { error: { code: 'service_busy', message: '' } } },
    done,
  ]);
  const afterBusy = await createClient({ ...base, xhr: busy.factory }).verify(
    { front: 'file:///f.jpg' },
    { ...quick, busyWaitMs: 1 }
  );
  assert.equal(afterBusy.ok, false);
});

test('precheck() says when it gave up on a slow link', async () => {
  jest.useFakeTimers();
  try {
    const stalled = createClient({
      ...base,
      fetch: ((_: unknown, init?: RequestInit) =>
        new Promise((_res, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new Error('aborted'))
          );
        })) as unknown as typeof fetch,
    });
    let timedOut = 0;
    const p = stalled.precheck('file:///f.jpg', 'cni', 'front', {
      onTimeout: () => timedOut++,
    });
    jest.advanceTimersByTime(PRECHECK_TIMEOUT_MS);
    assert.equal(await p, null);
    assert.equal(timedOut, 1);
    // Any other failure is not a slow link.
    const broken = createClient({
      ...base,
      fetch: (() => Promise.reject(new Error('offline'))) as typeof fetch,
    });
    assert.equal(
      await broken.precheck('file:///f.jpg', 'cni', 'front', {
        onTimeout: () => timedOut++,
      }),
      null
    );
    assert.equal(timedOut, 1);
  } finally {
    jest.useRealTimers();
  }
});

test('verify() keeps waiting once everything is sent: "sent" may only mean buffered', async () => {
  // The progress reaches 100 % at once, and the answer comes 300 ms later,
  // five times the stall delay: only the cap may end the try.
  const x = fakeXhr([
    {
      drive: (f) => {
        progress(f, 100);
        setTimeout(() => answer(f, 201, result), 300);
      },
    },
  ]);
  const out = await createClient({ ...base, xhr: x.factory }).verify(
    { front: 'file:///f.jpg' },
    { timeoutMs: 60, maxUploadMs: 2000, attempts: 1 }
  );
  assert.deepEqual(out, { ok: true, result });
});

test('verify() stops a running upload when its signal aborts, and tries no more', async () => {
  let fake: Fake | null = null;
  const x = fakeXhr([{ drive: (f) => (fake = f) }]);
  const ctl = new AbortController();
  const out = createClient({ ...base, xhr: x.factory }).verify(
    { front: 'file:///f.jpg' },
    { signal: ctl.signal }
  );
  await new Promise((r) => setImmediate(r));
  ctl.abort();
  await assert.rejects(out, (e: Error) => e.name === 'AbortError');
  assert.equal(fake!.aborted, true);
  assert.equal(x.sent.length, 1);
});

test('verify() gives up between retries when aborted, and sends nothing once aborted', async () => {
  const x = fakeXhr(['network', { status: 201, body: result }]);
  const ctl = new AbortController();
  const out = createClient({ ...base, xhr: x.factory }).verify(
    { front: 'file:///f.jpg' },
    { signal: ctl.signal, retryDelayMs: 10_000, onRetry: () => ctl.abort() }
  );
  await assert.rejects(out, (e: Error) => e.name === 'AbortError');
  assert.equal(x.sent.length, 1, 'no second try');
  const none = fakeXhr([]);
  await assert.rejects(
    createClient({ ...base, xhr: none.factory }).verify(
      { front: 'file:///f.jpg' },
      { signal: ctl.signal }
    ),
    (e: Error) => e.name === 'AbortError'
  );
  assert.equal(none.sent.length, 0);
});

test('a release build sends nothing to an http:// API', async () => {
  const g = globalThis as { __DEV__?: boolean };
  const was = g.__DEV__;
  g.__DEV__ = false;
  try {
    let calls = 0;
    const vn = createClient({
      ...base,
      apiUrl: 'http://api.example.com',
      fetch: (async () => {
        calls++;
        return json(200, {});
      }) as unknown as typeof fetch,
      xhr: () => {
        calls++;
        throw new Error('no upload expected');
      },
    });
    await assert.rejects(vn.session(), (e: unknown) => {
      assert.ok(e instanceof VerifNerApiError);
      assert.equal(e.code, 'insecure_api_url');
      return true;
    });
    const out = await vn.verify({ front: 'file:///front.jpg' });
    assert.equal(out.ok, false);
    assert.equal(!out.ok && out.error.code, 'insecure_api_url');
    assert.equal(await vn.precheck('file:///f.jpg', 'cni', 'front'), null);
    assert.equal(await vn.mrzKey('file:///f.jpg'), null);
    assert.equal(calls, 0);
  } finally {
    g.__DEV__ = was;
  }
});

test('https is always accepted; http only in development', () => {
  assert.equal(insecureApiUrl('https://api.verifner.com', false), null);
  assert.equal(insecureApiUrl('HTTPS://api.verifner.com', false), null);
  assert.equal(insecureApiUrl('http://192.168.1.20:8090', true), null);
  assert.match(insecureApiUrl('http://api.verifner.com', false) ?? '', /https/);
  assert.match(insecureApiUrl('ftp://x', true) ?? '', /https/);
  assert.match(insecureApiUrl('api.verifner.com', false) ?? '', /https/);
});
