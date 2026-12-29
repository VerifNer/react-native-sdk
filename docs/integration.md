# Integration guide

[← README](../README.md) · **English** · [Français](integration.fr.md)

From a test key to live verifications: your server opens a session, your app
shows the flow, your server reads the decision. Every option is in the
[reference](reference.md).

1. [Your server: open a session](#step-1-your-server-opens-a-session)
2. [Your app: install the SDK](#step-2-install-the-sdk)
3. [Your app: allow the camera](#step-3-allow-the-camera)
4. [Your app: show the flow](#step-4-show-the-flow)
5. [Your server: read the decision](#step-5-your-server-reads-the-decision)
6. [Test on a real phone](#step-6-test-on-a-real-phone)
7. [Go live](#step-7-go-live)

[Troubleshooting](#troubleshooting)

## Before you start

| You need | Notes |
|---|---|
| A VerifNer account and a **test key** (`vn_test_…`) | Console → Clés API. Test keys never store images and are never billed |
| A server you control | Any language. It holds the secret key and talks to the VerifNer API |
| A React Native app, 0.74 or newer | Bare React Native, or Expo with a **development build**. Expo Go cannot load the camera library |
| A real phone for testing | Simulators have no usable camera for documents |

Supported versions: [requirements](../README.md#requirements).

## Step 1: your server opens a session

Add one route to your server. It is called by your app when a customer starts
a verification.

```js
// POST /kyc/session  → { sessionId, clientToken }
app.post('/kyc/session', async (req, res) => {
  const r = await fetch('https://api.verifner.com/v1/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.VERIFNER_API_KEY}`, // vn_test_… or vn_live_…
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      reference: req.user.id, // your own id for this customer, returned to you as is
      // document_type: 'cni' | 'passport'  (optional: otherwise the person chooses)
    }),
  });
  if (!r.ok) return res.status(502).json({ error: 'could not open a session' });
  const s = await r.json();
  // Keep s.id with the customer: it is how you find the verdict later.
  await db.kyc.insert({ userId: req.user.id, sessionId: s.id, status: 'pending' });
  res.json({ sessionId: s.id, clientToken: s.client_token });
});
```

- Protect this route like any other in your app (the customer is signed in).
- A session lasts **15 minutes** and accepts **one** successful upload. Open a
  new one for each attempt; never store or reuse a `client_token`.
- Send **only** `id` and `client_token` to the app. The key itself never
  leaves the server.

## Step 2: install the SDK

**React Native CLI**

```sh
npm install @verifner/react-native react-native-vision-camera@^4.6 \
  react-native-svg
cd ios && pod install
```

**Expo** (a development build: Expo Go cannot load the camera library)

```sh
npx expo install @verifner/react-native react-native-vision-camera \
  react-native-svg
```

| Package | Why |
|---|---|
| `react-native-vision-camera` ^4.6 | The camera. Any other camera library fits behind a [small adapter](reference.md#another-camera-library) |
| `react-native-svg` ≥ 15 | Icons and illustrations |

## Step 3: allow the camera

**Expo.** Add the SDK's config plugin to `app.json`; it writes the camera
permission for both platforms and embeds VerifNer's font, Figtree:

```json
{
  "expo": {
    "plugins": ["@verifner/react-native"]
  }
}
```

Then `npx expo prebuild` and run a development build (`npx expo run:android`,
`npx expo run:ios`). The plugin's options:

| Option | Default | Description |
|---|---|---|
| `cameraPermission` | A French sentence | The text iOS shows when the flow first opens the camera |
| `nfc` | `false` | `true`, or `{ "usageDescription": "…" }`, turns on the [NFC chip reader](nfc.md) and writes its setup |
| `font` | `true` | Embeds Figtree (Regular and Medium, from the package's `assets/fonts`): copied into `ios/<YourApp>/` as bundle resources listed in `UIAppFonts`, and into `android/app/src/main/assets/fonts/`. The flow uses it when your app gives no font of its own. `false` embeds nothing and the flow uses the system font; set it too if your app already embeds files named `Figtree-Regular.ttf` or `Figtree-Medium.ttf` |

```json
["@verifner/react-native", { "cameraPermission": "The camera photographs your ID and your face." }]
```

vision-camera's own config plugin is not needed. If you keep it, set
`"enableMicrophonePermission": false`: the flow never records sound.

**React Native CLI.** iOS, in `ios/<YourApp>/Info.plist`:

```xml
<key>NSCameraUsageDescription</key>
<string>Nous utilisons la caméra pour photographier votre pièce d'identité et prendre un selfie.</string>
```

Android, in `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.CAMERA" />
```

The SDK asks the person for the permission itself, the first time the camera
opens. Rebuild the app after these changes.

Without Expo the flow uses the system font. For VerifNer's Figtree, link the
two files of `node_modules/@verifner/react-native/assets/fonts/` into your
app (for example with `react-native-asset`) and pass
`appearance={{ fonts: 'figtree' }}`: the flow cannot tell on its own that a
bare app has them, and iOS reports a font it does not have as an error.

## Step 4: show the flow

One screen: ask your server for a session, then render `<VerifNerFlow>` with
it. Copy it and replace `api` with your own HTTP client and `navigation` with
your router.

```tsx
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VerifNerFlow } from '@verifner/react-native';
import { visionCamera } from '@verifner/react-native/vision-camera';

type Session = { sessionId: string; clientToken: string };
type Props = { navigation: { replace(screen: string): void; goBack(): void } };

export function KycScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);

  // 1. Ask YOUR server for a session (step 1).
  useEffect(() => {
    api
      .post('/kyc/session')
      .then((r) => setSession(r.data))
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <Text>Impossible de démarrer la vérification.</Text>;
  if (!session) return <ActivityIndicator />;

  // 2. Hand it to the flow. The SDK does the rest.
  return (
    <VerifNerFlow
      sessionId={session.sessionId}
      clientToken={session.clientToken}
      apiUrl="https://api.verifner.com"
      camera={visionCamera}
      lang="fr"
      // Keeps the content clear of the status and navigation bars.
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      // The photos are in. Show a waiting screen; your server has the verdict.
      onComplete={() => navigation.replace('KycPending')}
      // The person leaves (close button, Android back on the first screen).
      onExit={() => navigation.goBack()}
      // An error was shown to the person: for your logs.
      onError={(e) => console.warn('kyc', e.code)}
    />
  );
}
```

Three things to get right:

- **Keep it clear of the system bars.** Pass the screen's safe-area insets
  as padding, as above. The SDK does not need a library for this; the
  example uses `react-native-safe-area-context`, which most apps already
  have (its `SafeAreaProvider` must wrap your app once, at the root: see the
  [library's setup](https://github.com/AppAndFlow/react-native-safe-area-context#usage)).
  Without the padding, the flow sits under Android's status and navigation
  bars. React Native's own `SafeAreaView` does nothing on Android.
- **Give the flow the whole screen.** It fills its parent (`flex: 1`); do not
  put it in a scroll view or under your own header.
- **`onComplete` means "photos received", not "verified".** By default the
  person sees « Vérification envoyée ». Move them to a waiting screen and let
  your server tell the app the outcome. `result` is null when the photos went
  through but the answer was lost on the network; don't rely on it.

[`example/`](../example/README.md) is a whole app built this way: an account
screen whose badge follows the server, the flow in the app's colours, and a
server that opens sessions, checks the webhook's signature and updates the
account, with a developer panel showing each step.

## Step 5: your server reads the decision

The verdict arrives on your server, in one of two ways. Use the webhook in
production; reading the session is fine while you build.

**A. Webhook (recommended).** Add an endpoint in the console (Webhooks). At
each verdict VerifNer sends a signed `POST`:

```js
app.post('/webhooks/verifner', express.raw({ type: 'application/json' }), async (req, res) => {
  // Verify the VerifNer-Signature header first: see the webhook guide below.
  const event = JSON.parse(req.body);
  if (event.type === 'verification.completed') {
    const v = event.data; // { id, verdict, final_verdict, score, document_type, ... }
    await onVerdict(v.final_verdict ?? v.verdict, v);
  }
  res.sendStatus(200);
});
```

Check the signature before trusting the body:
[webhook guide](https://docs.verifner.com/guides/webhooks).

**B. Read the session.** With the session `id` you kept in step 1:

```js
const r = await fetch(`https://api.verifner.com/v1/sessions/${sessionId}`, {
  headers: { Authorization: `Bearer ${process.env.VERIFNER_API_KEY}` },
});
const s = await r.json();
// s.status: 'pending' | 'completed' | 'expired'
// s.result: null until completed, then { verdict, final_verdict, score, document_type }
```

**What to do with the verdict:**

| `verdict` | Meaning | What you do |
|---|---|---|
| `verified` | Every check passed (score 0.90 or more) | Accept the customer |
| `review` | A doubt (score 0.60 to 0.89) | A person on your team looks at it in the console (Sessions). Their decision arrives as `final_verdict`, in a second webhook |
| `rejected` | A check failed (score under 0.60) | Refuse, or let the customer try again with a new session |

When `final_verdict` is set, it replaces `verdict`.

## Step 6: test on a real phone

Use your **test key**. Nothing is stored or billed.

1. Start your server with `VERIFNER_API_KEY=vn_test_…`.
2. Run the app on a physical phone and open your KYC screen. The welcome
   screen shows a « MODE TEST » badge.
3. Go through the flow: document, selfie, sending.
4. Check that your server received the verdict (step 5), and that the session
   appears in the console under Sessions, in test mode.

Check these before you call it done:

- [ ] On Android and on iOS, nothing sits under the status bar or the
      navigation bar, and « Sécurisé par VerifNer » shows under the button.
- [ ] After each document photo, the review picture shows the document
      filling the frame.
- [ ] The selfie is accepted and the flow reaches « Vérification envoyée ».
- [ ] Refusing the camera permission shows a screen with a button to the
      phone's settings.
- [ ] Turning the network off during sending shows a retry, and the retry
      works.
- [ ] A session left open for 15 minutes shows « Session expirée », and a new
      session works.
- [ ] Your server decides from the webhook or the session, never from
      `onComplete`.

## Step 7: go live

1. In the console, accept the terms to open live mode (owner or admin), and
   make sure the prepaid wallet has a balance if your plan needs one.
2. Create a **live key** (`vn_live_…`) and put it on your server in place of
   the test key. Nothing changes in the app.
3. Point your production webhook endpoint at your production server.
4. Run one real verification end to end before opening it to customers.

In live mode a verification with an empty wallet is refused before any work
(`insufficient_balance`); the person sees « Service momentanément
indisponible ».

## Troubleshooting

| What you see | Cause | Fix |
|---|---|---|
| The flow is under the clock, or its button under the navigation bar (Android) | The flow was not given the safe area | Pass the safe-area insets as padding (step 4) |
| The app crashes or shows a red screen when the camera opens, in Expo Go | Expo Go cannot load native camera code | Use a development build (`npx expo prebuild`, then run it) |
| « Caméra inaccessible » straight away | Permission missing from `Info.plist` or the manifest, or the app was not rebuilt | Step 3, then rebuild |
| « Session expirée » on the first screen | The session is older than 15 minutes, or was already used | Open a new session for each attempt (step 1); never reuse one |
| `session_invalid` in `onError` | Wrong `sessionId` / `clientToken`, or `apiUrl` points at another environment than the key | Send the app exactly what `POST /v1/sessions` returned, and use the same API in both places |
| « Pas de connexion » although the phone is online | The app cannot reach `apiUrl` (a local address, plain `http://` blocked by the OS) | Use `https://api.verifner.com`. For a local API on Android, `adb reverse` and allow cleartext in debug only |
| The verdict never reaches your server | No webhook endpoint for that mode, or it answers an error | Console → Webhooks: check the endpoint and its delivery log. Test and live endpoints are separate |
| « Service momentanément indisponible » | Live key and empty wallet (`insufficient_balance`) | Top up in the console (Portefeuille) |
| Jest fails in your app on `import` inside `@verifner/react-native` | The package ships ES modules | Add it to `transformIgnorePatterns`, e.g. `node_modules/(?!(react-native\|@react-native\|@verifner)/)` |

Still stuck: the console's Journaux page lists every call your key and
sessions made, with its error code.
