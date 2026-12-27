// Follows the server: the account and everything that happened, live. Long
// polling, so it works the same on every phone and network, with no socket.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  nextState,
  type Account,
  type LogEntry,
  type ServerState,
} from './api';

export interface ServerView {
  online: boolean;
  account: Account | null;
  webhook: ServerState['webhook'] | null;
  api: string | null;
  log: LogEntry[];
  /** Something the app did, for the same timeline (never sent anywhere). */
  addLocal: (title: string, detail?: string) => void;
}

export function useServer(): ServerView {
  const [online, setOnline] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [webhook, setWebhook] = useState<ServerState['webhook'] | null>(null);
  const [api, setApi] = useState<string | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const local = useRef(-1);

  useEffect(() => {
    let alive = true;
    let seq = 0;
    let ctrl = new AbortController();
    (async () => {
      while (alive) {
        try {
          ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 30_000);
          const s = await nextState(seq, ctrl.signal);
          clearTimeout(timer);
          if (!alive) return;
          // A restarted server counts from zero again: start over.
          if (s.seq < seq) setLog([]);
          seq = s.seq;
          setOnline(true);
          setAccount(s.account);
          setWebhook(s.webhook);
          setApi(s.api);
          if (s.log.length) setLog((l) => [...l, ...s.log].slice(-200));
        } catch {
          if (!alive) return;
          setOnline(false);
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    })();
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, []);

  const addLocal = useCallback((title: string, detail?: string) => {
    setLog((l) => [
      ...l,
      {
        seq: local.current--,
        at: new Date().toISOString(),
        actor: 'app' as const,
        title,
        ...(detail ? { detail } : {}),
      },
    ]);
  }, []);

  return { online, account, webhook, api, log, addLocal };
}
