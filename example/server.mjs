// A stand-in for the customer's server: opens a session with the secret key
// and hands the app `{ sessionId, clientToken }`. Never ship the secret key
// in the app.
//   VERIFNER_API_KEY=vn_test_… node example/server.mjs
import http from 'node:http';

const API = process.env.VERIFNER_API_URL ?? 'http://localhost:8080';
const KEY = process.env.VERIFNER_API_KEY;
const PORT = Number(process.env.PORT ?? 3000);
if (!KEY) {
  console.error('set VERIFNER_API_KEY to a vn_test_… key (npm run create-key in verifner-platform)');
  process.exit(1);
}

http
  .createServer(async (req, res) => {
    const send = (status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (req.method === 'POST' && req.url === '/kyc/session') {
      const r = await fetch(`${API}/v1/sessions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ reference: `rn-demo-${Date.now()}` }),
      });
      if (!r.ok) return send(502, { error: `could not open a session: ${r.status} ${await r.text()}` });
      const s = await r.json();
      return send(200, { sessionId: s.id, clientToken: s.client_token, apiUrl: API });
    }
    if (req.method === 'GET' && req.url?.startsWith('/kyc/session/')) {
      // The decision comes from here (or the webhook), never from the app.
      const r = await fetch(`${API}/v1/sessions/${req.url.slice('/kyc/session/'.length)}`, { headers: { authorization: `Bearer ${KEY}` } });
      return res.writeHead(r.status, { 'content-type': 'application/json' }).end(await r.text());
    }
    send(404, { error: 'not found' });
  })
  .listen(PORT, () => console.log(`stand-in server on http://localhost:${PORT}  (API ${API})`));
