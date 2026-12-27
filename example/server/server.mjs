// The demo app's server: what your own backend does around VerifNer, with
// nothing but Node. It holds the secret key (never the app), opens a session
// for the signed-in user, receives the webhook, checks its signature, updates
// the account and tells the app. One fictional user, kept in memory.
//
//   VERIFNER_API_KEY=vn_test_… VERIFNER_WEBHOOK_SECRET=… node example/server/server.mjs
//
// Webhooks reach it one of two ways:
//   - on your machine: `npx @verifner/cli listen --forward localhost:3000/webhooks/verifner`
//     prints a secret: pass it as VERIFNER_WEBHOOK_SECRET;
//   - at a public https address (a tunnel, a deployed copy): set PUBLIC_URL and
//     the server registers its own endpoint with POST /v1/webhooks once, and
//     keeps the secret it gets back in example/server/.webhook.json.
import http from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const API = (process.env.VERIFNER_API_URL ?? 'https://api.verifner.com').replace(/\/$/, '');
const KEY = process.env.VERIFNER_API_KEY;
const PORT = Number(process.env.PORT ?? 3000);
const PUBLIC_URL = process.env.PUBLIC_URL?.replace(/\/$/, '');
const HOOK_PATH = '/webhooks/verifner';
const HOOK_FILE = fileURLToPath(new URL('./.webhook.json', import.meta.url));
/** Signatures older than this are refused, as VerifNer's own receivers do. */
const TOLERANCE_S = 300;
/** No webhook this long after the photos: read the session instead. */
const FALLBACK_MS = 20_000;

if (!KEY?.startsWith('vn_test_')) {
  console.error('Set VERIFNER_API_KEY to a test key (vn_test_…, console → Clés API). The demo never uses a live key.');
  process.exit(1);
}

let secret = process.env.VERIFNER_WEBHOOK_SECRET ?? null;
let webhook = { mode: secret ? 'forward' : 'none', url: null };

// ── The account and what happened to it ────────────────────────────────
const USER = 'demo-42';
const account = { user_id: USER, status: 'unverified', session_id: null, verification_id: null, updated_at: new Date().toISOString() };
/** The session whose verdict is in: the app's "photos sent" may arrive after the webhook. */
let decidedSession = null;
const log = [];
let seq = 0;
const waiting = new Set();
const seen = new Set();

function note(actor, title, extra = {}) {
  log.push({ seq: ++seq, at: new Date().toISOString(), actor, title, ...extra });
  if (log.length > 200) log.shift();
  for (const wake of waiting) wake();
  waiting.clear();
}

function setStatus(status) {
  account.status = status;
  account.updated_at = new Date().toISOString();
}

const STATUS = { verified: 'verified', review: 'review', rejected: 'rejected' };

/** A verdict reached the server, by webhook or by reading the session. */
function decide(verdict, verificationId, how) {
  const status = STATUS[verdict];
  if (!status) return;
  account.verification_id = verificationId;
  decidedSession = account.session_id;
  setStatus(status);
  note('server', `Compte mis à jour : ${LABEL[status]}`, { detail: how });
}
const LABEL = { unverified: 'non vérifié', pending: 'en cours', verified: 'vérifié', review: 'en revue', rejected: 'refusé' };

// ── VerifNer, with the secret key ──────────────────────────────────────
async function verifner(method, path, body) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${KEY}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${json?.error?.code ?? ''}`.trim());
  return json;
}

async function registerWebhook() {
  const url = `${PUBLIC_URL}${HOOK_PATH}`;
  const saved = await readFile(HOOK_FILE, 'utf8').then(JSON.parse, () => null);
  if (saved?.url === url && saved.secret) {
    secret = saved.secret;
  } else {
    // Created once per address: the secret is only ever shown at creation.
    const ep = await verifner('POST', '/v1/webhooks', { url, description: 'App démo React Native' });
    secret = ep.secret;
    await writeFile(HOOK_FILE, JSON.stringify({ url, id: ep.id, secret }), { mode: 0o600 });
    note('server', 'Endpoint de webhook enregistré', { detail: `POST /v1/webhooks → ${url}` });
  }
  webhook = { mode: 'registered', url };
}

/** The signature check every receiver runs: HMAC-SHA256 of "<t>.<body>". */
function signatureOk(header, body) {
  if (!secret || !header) return false;
  const parts = new Map(header.split(',').map((kv) => kv.trim().split('=')));
  const t = Number(parts.get('t'));
  const v1 = parts.get('v1');
  if (!Number.isInteger(t) || !v1 || Math.abs(Date.now() / 1000 - t) > TOLERANCE_S) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(`${t}.${body}`).digest('hex'));
  const given = Buffer.from(v1);
  return given.length === want.length && timingSafeEqual(given, want);
}

/** What the panel shows of an event: the decision, never what was read on the document. */
const shown = (e) => ({
  id: e.id,
  type: e.type,
  created_at: e.created_at,
  data: {
    id: e.data?.id,
    mode: e.data?.mode,
    verdict: e.data?.verdict,
    final_verdict: e.data?.final_verdict ?? null,
    score: e.data?.score,
    document_type: e.data?.document_type,
    metadata: e.data?.metadata ?? null,
  },
});

// ── HTTP ───────────────────────────────────────────────────────────────
const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });

const send = (res, status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));

const state = (after) => ({ seq, account, webhook, api: API, log: log.filter((e) => e.seq > after) });

async function handle(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');

  // The app follows the account: answers at once if something happened
  // since `after`, else waits up to 25 s for the next thing (long polling).
  if (req.method === 'GET' && url.pathname === '/api/state') {
    const after = Number(url.searchParams.get('after') ?? 0);
    if (url.searchParams.get('wait') !== '1' || seq > after) return send(res, 200, state(after));
    const wake = () => {
      clearTimeout(timer);
      send(res, 200, state(after));
    };
    const timer = setTimeout(() => {
      waiting.delete(wake);
      send(res, 200, state(after));
    }, 25_000);
    waiting.add(wake);
    req.on('close', () => {
      clearTimeout(timer);
      waiting.delete(wake);
    });
    return;
  }

  // A session for the signed-in user. The app gets the id and the client
  // token, nothing else; the user id rides in metadata and comes back in
  // the webhook. A test key may pick a scenario: any photo, a set verdict.
  if (req.method === 'POST' && url.pathname === '/api/session') {
    const { scenario } = JSON.parse((await readBody(req)) || '{}');
    const s = await verifner('POST', '/v1/sessions', {
      reference: `demo-${Date.now()}`,
      metadata: { user_id: USER },
      ...(scenario ? { scenario } : {}),
    });
    account.session_id = s.id;
    note('server', 'Session ouverte', { detail: `POST /v1/sessions${scenario ? ` · scénario ${scenario}` : ''}` });
    return send(res, 200, { sessionId: s.id, clientToken: s.client_token, apiUrl: API });
  }

  // The app says the photos went through. The verdict comes from VerifNer,
  // never from the app: this only shows "in progress" meanwhile.
  if (req.method === 'POST' && url.pathname === '/api/submitted') {
    const { sessionId } = JSON.parse((await readBody(req)) || '{}');
    if (sessionId !== account.session_id) return send(res, 409, { error: 'not the current session' });
    if (decidedSession === sessionId) {
      note('app', 'Photos envoyées', { detail: 'le verdict était déjà arrivé par le webhook' });
    } else if (account.status === 'unverified' || account.status === 'rejected') {
      setStatus('pending');
      note('app', 'Photos envoyées', { detail: 'le parcours a terminé, le compte attend le verdict' });
    }
    // The webhook is the way; this is the safety net if it never comes.
    setTimeout(() => void fallback(sessionId), FALLBACK_MS);
    return send(res, 200, { ok: true });
  }

  if (req.method === 'POST' && url.pathname === '/api/reset') {
    Object.assign(account, { session_id: null, verification_id: null });
    decidedSession = null;
    setStatus('unverified');
    note('server', 'Compte remis à zéro');
    return send(res, 200, { ok: true });
  }

  // The webhook. Answer 2xx fast: VerifNer retries anything else.
  if (req.method === 'POST' && url.pathname === HOOK_PATH) {
    const body = await readBody(req);
    if (!signatureOk(req.headers['verifner-signature'], body)) {
      note('verifner', 'Webhook refusé : signature invalide', { detail: secret ? 'vérifiez VERIFNER_WEBHOOK_SECRET' : 'aucun secret configuré' });
      return send(res, 400, { error: 'bad signature' });
    }
    send(res, 200, { ok: true });
    const event = JSON.parse(body);
    if (seen.has(event.id)) return; // a retry of an event already handled
    seen.add(event.id);
    note('verifner', `${event.type} reçu`, { detail: 'signature HMAC valide', json: shown(event) });
    if (event.type === 'verification.completed' && event.data?.metadata?.user_id === USER) {
      // After a human review VerifNer sends the event again with final_verdict.
      decide(event.data.final_verdict ?? event.data.verdict, event.data.id, event.data.final_verdict ? 'décision humaine (final_verdict)' : 'par le webhook');
    }
    return;
  }

  send(res, 404, { error: 'not found' });
}

async function fallback(sessionId) {
  if (account.session_id !== sessionId || account.status !== 'pending') return;
  try {
    const s = await verifner('GET', `/v1/sessions/${sessionId}`);
    if (account.status !== 'pending') return;
    if (s.result) decide(s.result.final_verdict ?? s.result.verdict, s.verification_id, `pas de webhook après ${FALLBACK_MS / 1000} s : lu avec GET /v1/sessions/:id`);
  } catch (e) {
    note('server', 'Lecture de la session impossible', { detail: String(e.message ?? e) });
  }
}

http
  .createServer((req, res) =>
    handle(req, res).catch((e) => {
      note('server', 'Erreur', { detail: String(e.message ?? e) });
      if (!res.headersSent) send(res, 502, { error: String(e.message ?? e) });
    })
  )
  .listen(PORT, async () => {
    if (PUBLIC_URL) await registerWebhook().catch((e) => console.error('webhook registration failed:', e.message));
    console.log(`demo server on http://localhost:${PORT}  (API ${API})`);
    if (webhook.mode === 'registered') console.log(`webhooks: ${webhook.url}`);
    else if (webhook.mode === 'forward') console.log(`webhooks: forwarded to http://localhost:${PORT}${HOOK_PATH}`);
    else console.log(`webhooks: none yet. Run \`npx @verifner/cli listen --forward localhost:${PORT}${HOOK_PATH}\` and restart with VERIFNER_WEBHOOK_SECRET, or set PUBLIC_URL.`);
    note('server', 'Serveur démarré', { detail: webhook.mode === 'none' ? 'pas de webhook configuré' : webhook.mode === 'forward' ? 'webhooks renvoyés par la CLI' : 'endpoint de webhook enregistré' });
  });
