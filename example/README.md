# Example: Nafa, a whole integration

A small fintech app, Nafa (fictional), that verifies its users with VerifNer,
and the server behind it. It shows the complete loop a React Native team
builds:

1. **Your server opens a session** with the secret key and gives the app the
   session id and its client token, never the key (`server/server.mjs`,
   `POST /api/session`). The user's id rides in `metadata`.
2. **The app shows `<VerifNerFlow>`** with that session, in the app's own
   colours and fonts (`appearance`, `src/theme.ts`).
3. **VerifNer calls your webhook** with `verification.completed`. The server
   checks the `VerifNer-Signature` HMAC, finds the user from `metadata`, and
   updates the account.
4. **The app follows the account live** and its badge turns to « Identité
   vérifiée », « En cours d'examen » or « Non confirmée ». The app never
   decides: it shows what the server holds.

A developer panel (« Mode test · Panneau développeur ») shows each step as it
happens (App → VerifNer → Webhook → Compte), the timeline, the last event
received, and lets you pick a **test scenario** for the next verification:
with a test key any photo will do and the verdict is set (`verified`,
`review`, `rejected`, `expired`, `face_mismatch`). Real photos are analysed
for real: use a specimen, never a real person's document.

```
example/
  App.tsx              the app: fonts, the account screen, the flow
  src/theme.ts         Nafa's colours and fonts, and the flow's appearance
  src/api.ts           calls to the demo server
  src/useServer.ts     follows the account live (long polling)
  src/screens/Home.tsx the account screen and its states
  src/components/      badge, buttons, icons, developer panel
  server/server.mjs    the server: session, webhook, signature, account (Node, no dependencies)
```

## Run it

You need Node 20 or newer, a **test** key (console → Clés API; test keys never
store images and never draw on the wallet), and a phone or emulator with a
camera. Expo Go cannot load the camera: the example is a development build.

**1. The server**

```sh
cd example
npm install
VERIFNER_API_KEY=vn_test_… npm run server
```

It refuses a live key. `VERIFNER_API_URL` points it at another API
(default `https://api.verifner.com`).

**2. Webhooks to your machine.** In another terminal, the VerifNer CLI
forwards your test events to the server and signs them like real webhooks:

```sh
VERIFNER_API_KEY=vn_test_… npx @verifner/cli listen --forward localhost:3000/webhooks/verifner
```

It prints a signing secret: restart the server with it.

```sh
VERIFNER_API_KEY=vn_test_… VERIFNER_WEBHOOK_SECRET=whsec_… npm run server
```

With a public https address instead (a tunnel, a deployed copy), set
`PUBLIC_URL=https://…` and the server registers its own endpoint with
`POST /v1/webhooks` at start, keeping the secret in `server/.webhook.json`
(ignored by git). That is what your production server does once. If no
webhook arrives within 20 s, the server reads `GET /v1/sessions/:id`
instead, and says so in the panel.

**3. The app**

```sh
cp .env.example .env     # EXPO_PUBLIC_SERVER_URL, the server's address as the phone sees it
npm run android          # or: npm run ios
```

On an Android phone over USB or wireless debugging, `adb reverse tcp:3000
tcp:3000` and keep `http://localhost:3000`; otherwise use your computer's
address on the local network. Plain `http://` is allowed in this example
only (`usesCleartextTraffic` in `app.json`); your app talks to its server
over https.

## The chip (NFC)

The panel's « Lecture de la puce (NFC) » sets the flow's `nfc` policy:
off, optional (the default here) or required. The SDK's native reader is
off by default, so the step only appears once the build turns it on. After
`npx expo prebuild`, add to `android/gradle.properties`:

```properties
verifnerNfcEnabled=true
android.packagingOptions.excludes=META-INF/versions/9/OSGI-INF/MANIFEST.MF
```

then `npm run android` again. iOS needs the NFC capability and two
`Info.plist` keys: see [docs/nfc.md](../docs/nfc.md). The example depends
on the package itself (`"@verifner/react-native": "file:.."`) so that this
native module is linked; its JavaScript still runs from `../src`.

With a test key the chip is read and checked for real. On a local API, the
Niger signers are only trusted when it runs with `TRUSTED_SIGNERS_DIR`
(`infra/signers` in the platform repository); otherwise `chip_authenticity`
warns that the root authority is not on file.

## From here to your app

- `npm install @verifner/react-native` and its peer dependencies (see the
  main README). The example runs the SDK from `../src` through
  `metro.config.js`; your app keeps Expo's default Metro config.
- Keep the secret key and the decision on your server. The webhook is the
  source of truth; `GET /v1/sessions/:id` is the fallback.
- `appearance` takes your colours and fonts on every plan. The logo, texts
  and button shape are set in the console (Personnalisation, Entreprise
  plan) and arrive with the session.
- The panel shows the decision, never what was read on the document: keep
  personal data out of logs and screens that don't need it.
