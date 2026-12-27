// The app talks to its own server only (server/server.mjs). The server holds
// the secret key and decides; the app shows what it is told.
export const SERVER_URL =
  process.env.EXPO_PUBLIC_SERVER_URL ?? 'http://localhost:3000';

export type AccountStatus =
  'unverified' | 'pending' | 'verified' | 'review' | 'rejected';

export interface Account {
  user_id: string;
  status: AccountStatus;
  session_id: string | null;
  verification_id: string | null;
  updated_at: string;
}

export interface LogEntry {
  seq: number;
  at: string;
  actor: 'server' | 'app' | 'verifner';
  title: string;
  detail?: string;
  json?: unknown;
}

export interface ServerState {
  seq: number;
  account: Account;
  webhook: { mode: 'forward' | 'registered' | 'none'; url: string | null };
  api: string;
  log: LogEntry[];
}

export interface Session {
  sessionId: string;
  clientToken: string;
  apiUrl: string;
}

/** Test scenarios: any photo, a set outcome (test keys only). */
export type Scenario =
  'verified' | 'review' | 'rejected' | 'expired' | 'face_mismatch';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${SERVER_URL}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return (await r.json()) as T;
}

export const openSession = (scenario: Scenario | null) =>
  call<Session>('/api/session', {
    method: 'POST',
    body: JSON.stringify(scenario ? { scenario } : {}),
  });

export const submitted = (sessionId: string) =>
  call<{ ok: true }>('/api/submitted', {
    method: 'POST',
    body: JSON.stringify({ sessionId }),
  });

export const resetAccount = () =>
  call<{ ok: true }>('/api/reset', { method: 'POST', body: '{}' });

/** Answers at once if anything happened after `after`, else within 25 s. */
export const nextState = (after: number, signal: AbortSignal) =>
  call<ServerState>(`/api/state?after=${after}&wait=1`, { signal });
