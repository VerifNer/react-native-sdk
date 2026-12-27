# @verifner/react-native

[![npm](https://img.shields.io/npm/v/@verifner/react-native)](https://www.npmjs.com/package/@verifner/react-native)
[![CI](https://github.com/VerifNer/react-native-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/VerifNer/react-native-sdk/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

**English** · [Français](./README.fr.md)

> **Alpha.** The API may change before 0.1.0: read the
> [changelog](./CHANGELOG.md) before upgrading, and see
> [What the alpha does not do yet](#what-the-alpha-does-not-do-yet).

Guided identity capture for the VerifNer verification API in a React Native
app: document front (and back for a CNI), selfie, live quality gates,
compression for 3G, upload with a short-lived client token. The React Native
counterpart of [`@verifner/web`](https://docs.verifner.com/guides/web-sdk):
same session flow, same screens, same French and English copy.

## Contents

- [How it works](#how-it-works)
- [Before you start](#before-you-start) and [requirements](#requirements)
- **Integration, step by step**
  1. [Your server: open a session](#step-1-your-server-opens-a-session)
  2. [Your app: install the SDK](#step-2-install-the-sdk)
  3. [Your app: allow the camera](#step-3-allow-the-camera)
  4. [Your app: show the flow](#step-4-show-the-flow)
  5. [Your server: read the decision](#step-5-your-server-reads-the-decision)
  6. [Test on a real phone](#step-6-test-on-a-real-phone)
  7. [Go live](#step-7-go-live)
- [Troubleshooting](#troubleshooting)
- Reference: [props](#props), [colours and fonts](#your-colours-and-fonts), [gallery](#gallery),
  [errors](#errors-shown-in-the-app), [headless use](#headless-use),
  [another camera library](#another-camera-library), [NFC chip reading](#nfc-chip-reading-optional)
- [Data and privacy](#data-and-privacy)
- [What the SDK does for you](#what-the-sdk-does-for-you) ·
  [What the alpha does not do yet](#what-the-alpha-does-not-do-yet)

## How it works

Three parties, and one rule: **the secret key stays on your server**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/how-it-works-dark.svg">
  <img src="docs/assets/how-it-works.svg" width="640" alt="Your app asks your server for a session; your server opens it with its secret key and gives the app a session id and client token; the app sends the photos, selfie and chip to VerifNer with that token; VerifNer sends the verdict to your server by webhook.">
</picture>

1. Your **server** opens a session with your secret key and gets a session
   `id` and a `client_token`.
2. Your **app** gives those two values to `<VerifNerFlow>`. The SDK guides the
   person (document, selfie), checks the photos, and uploads them.
3. VerifNer answers with a verdict: `verified`, `review` or `rejected`.
4. Your **server** reads that verdict from the webhook or from
   `GET /v1/sessions/:id`, and decides what happens to the customer.

> **Never decide from the app.** What the app receives is for display only: a
> modified app can show anything. The decision is the one your server reads.

## Before you start

| You need | Notes |
|---|---|
| A VerifNer account and a **test key** (`vn_test_…`) | Console → Clés API. Test keys never store images and are never billed |
| A server you control | Any language. It holds the secret key and talks to the VerifNer API |
| A React Native app, 0.74 or newer | Bare React Native, or Expo with a **development build**. Expo Go cannot load the camera library |
| A real phone for testing | Simulators have no usable camera for documents |

### Requirements

| | Supported | Tested |
|---|---|---|
| React Native | 0.74 or newer | 0.81, new architecture (Expo SDK 54) |
| React | 18.2 or newer | 19.1 |
| Android | 7.0 (API 24) or newer | Pixel phones |
| iOS | React Native's minimum; 15.1 or newer with the NFC reader | Builds; not yet run on an iPhone |
| Expo | Development builds. Expo Go cannot load the camera library | SDK 54 |
| `react-native-vision-camera` | 4.6 or newer within 4.x. 5 is a different API | 4.7 |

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

```sh
npm install @verifner/react-native \
  react-native-vision-camera@^4.6 \
  react-native-svg \
  @react-native-community/image-editor \
  react-native-safe-area-context
cd ios && pod install
```

| Package | Why |
|---|---|
| `react-native-vision-camera` ^4.6 | The camera. Any other camera library fits behind a [small adapter](#another-camera-library) |
| `react-native-svg` ≥ 15 | Icons and illustrations |
| `@react-native-community/image-editor` ≥ 4.2 | Crops the photo to the guide and compresses it to about 300 KB |
| `react-native-safe-area-context` | Keeps the flow clear of the status and navigation bars. Most apps already have it |

**Expo.** Install with `npx expo install` so the versions match your SDK, and
let vision-camera's config plugin write the permission (instead of step 3):

```sh
npx expo install @verifner/react-native react-native-vision-camera \
  react-native-svg @react-native-community/image-editor react-native-safe-area-context
```

```json
{
  "expo": {
    "plugins": [
      ["react-native-vision-camera", {
        "cameraPermissionText": "La caméra photographie votre pièce d'identité et votre visage.",
        "enableMicrophonePermission": false
      }]
    ]
  }
}
```

Then `npx expo prebuild` and run a development build (`npx expo run:android`,
`npx expo run:ios`).

## Step 3: allow the camera

**iOS**, in `ios/<YourApp>/Info.plist`:

```xml
<key>NSCameraUsageDescription</key>
<string>Nous utilisons la caméra pour photographier votre pièce d'identité et prendre un selfie.</string>
```

**Android**, in `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.CAMERA" />
```

The SDK asks the person for the permission itself, the first time the camera
opens. Rebuild the app after these changes.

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

- **`SafeAreaProvider`** must wrap your app once, at the root (see the
  [library's setup](https://github.com/AppAndFlow/react-native-safe-area-context#usage)).
  Without the padding above, the flow sits under Android's status and
  navigation bars. React Native's own `SafeAreaView` does nothing on Android.
- **Give the flow the whole screen.** It fills its parent (`flex: 1`); do not
  put it in a scroll view or under your own header.
- **`onComplete` means "photos received", not "verified".** By default the
  person sees « Vérification envoyée ». Move them to a waiting screen and let
  your server tell the app the outcome. `result` is null when the photos went
  through but the answer was lost on the network; don't rely on it.

[`example/`](example/README.md) is a whole app built this way: an account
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
| The flow is under the clock, or its button under the navigation bar (Android) | The flow was not given the safe area | Pass the insets as padding (step 4), with `SafeAreaProvider` at the root of the app |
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

## Props

| Prop | Type | Default | Description |
|---|---|---|---|
| `sessionId` | string | required | The session `id` |
| `clientToken` | string | required | The session `client_token` |
| `apiUrl` | string | required | `https://api.verifner.com` |
| `camera` | `CameraAdapter` | required | `visionCamera`, or [your own](#another-camera-library) |
| `lang` | `fr` or `en` | `fr` | The welcome screen also has a switch |
| `documentType` | `cni` or `passport` | | Skips the document picker |
| `selfie` | boolean | `true` | Ask for a selfie |
| `theme` | `light`, `dark` or `auto` | `auto` | `auto` follows the phone |
| `appearance` | object | VerifNer's | Your colours and fonts, on every plan: see [Your colours and fonts](#your-colours-and-fonts) |
| `fontFamily` | string | system font | A font registered in your app; shorthand for `appearance.fonts.regular` |
| `branding` | object | | Deprecated: use `appearance`. Only `color` and `theme` still apply. The logo, texts and button shape are set in the console (Personnalisation, Entreprise plan) and arrive with the session |
| `autoCapture` | boolean | `false` | Document photos take themselves once sharp and steady. By default the person taps a shutter that lights up when the view is right |
| `precheck` | boolean | `true` | On "Vérifiez la photo", VerifNer's vision model says what to fix (wrong side, cut off, glare…). Advice only, never blocking. It gets a lighter copy of the photo (at most 1024 px, quality 0.6), and once a check has gone unanswered for 7 s the next ones are skipped, so a slow connection keeps its bandwidth for the upload |
| `liveness` | boolean | `true` | After the selfie, the person turns their head left and right in a random order (about 6 s) while the camera takes small frames, sent with the selfie for the API's liveness check: a printed photo or a screen cannot follow. Needs the selfie and a camera adapter with `takeSnapshot` |
| `faceModel` | `'builtin'` \| string \| `false` | `'builtin'` | The selfie's face detector: the camera asks for one face, near enough, centred in the oval. `'builtin'` uses the cascade that ships in the package (about 330 KB of JavaScript, no download); a URL loads another one (given up after 10 s, tried again on the next selfie); `false` keeps only the sharpness and light checks. A cascade that cannot load just drops the face checks |
| `country` | string | Niger | The issuing country picked at first, alpha-3 (`'SEN'`) or alpha-2 |
| `countries` | string[] | every country | The countries the person may choose from. A passport is offered for each, an identity card only where VerifNer reads it (Niger, Mali, Burkina Faso, Senegal, Côte d'Ivoire, Ghana). With one country the picker is not shown |
| `flags` | string \| `false` | cdn.verifner.com | Base URL of the round flags (`<url>/sn.svg`), or `false` for the country code in a disc |
| `nfc` | `boolean \| 'off' \| 'optional' \| 'required'` | `'off'` | After the document photos, read the document's chip over NFC and send it with them. `true` is `'optional'`. Needs the native reader turned on ([docs/nfc.md](docs/nfc.md)). See [NFC chip reading](#nfc-chip-reading-optional) |
| `showVerdict` | boolean | `false` | Show the verdict (verified, in review, not confirmed), never its reasons. By default: "Vérification envoyée" |
| `pickImage` | `() => Promise<ImageFile \| null>` | | Offer the gallery for document photos (never the selfie) |
| `removeFile` | `(uri: string) => unknown` | | Deletes a local file. Strongly recommended: the flow writes photos of the document and the face to the app's cache (camera shots, the quality gate's snapshots, the uploads) and deletes each one as soon as it is done with it. One line with your file library, e.g. `(uri) => RNFS.unlink(uri.replace('file://', ''))` or, with `expo-file-system`, `(uri) => new File(uri).delete()` |
| `onComplete` | `(result) => void` | | `{ id, verdict, score, document_type, latency_ms, created_at }`, or null when the photos went through but the answer was lost |
| `onError` | `({ code, message }) => void` | | An error shown to the person |
| `onStep` | `(step) => void` | | `intro`, `document`, `prepare`, `front`, `back`, `chip`, `selfie`, `review`, `uploading`, `result`, `error` |
| `onExit` | `() => void` | | Adds a close button on the last screen and on errors, and handles Android's back on the first screen |
| `style` | ViewStyle | | Style of the root view |

The flow fills its parent (`flex: 1`); keep it clear of the system bars as in [step 4](#step-4-show-the-flow).

### Your colours and fonts

`appearance` puts the flow in your app's colours and fonts. Any colour left
out keeps VerifNer's; `darkColors` replaces `colors` in the dark theme.

```tsx
<VerifNerFlow
  // …
  theme="dark"
  appearance={{
    colors: {
      accent: '#f5a524',      // buttons, progress, selection, camera guides
      onAccent: '#15120a',    // text on the accent; left out, white or near-black, whichever reads better
      background: '#0c0d10',
      surface: '#16181d',     // cards, tips
      border: '#23262e',
      text: '#eceef1',
      textSecondary: '#9aa1ab',
      textMuted: '#6f7682',
    },
    fonts: {
      regular: 'Inter-Regular',
      medium: 'Inter-SemiBold',     // weights 500 and 600
      bold: 'Inter-Bold',           // 700 and above
      heading: 'SpaceGrotesk-Bold', // screen titles
    },
  }}
/>
```

On Android each weight of a custom font is a family of its own, so name one
per weight, as registered in your app (with Expo, the names given to
`useFonts`). With `regular` alone, bolder text asks the system to embolden it.
The logo, the texts and the button shape are the console's branding
(Entreprise plan), sent with the session; your colours apply over its colour.

### Gallery

```tsx
import { launchImageLibrary } from 'react-native-image-picker';

<VerifNerFlow
  {...}
  pickImage={async () => {
    const r = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    const a = r.assets?.[0];
    return a?.uri && a.width && a.height ? { uri: a.uri, width: a.width, height: a.height } : null;
  }}
/>
```

## Errors shown in the app

| `code` | Cause | What the person sees |
|---|---|---|
| `unreadable`, `not_an_image`, `extraction_failed` | Photo too blurred or unreadable (422) | A button to retake. The session stays usable |
| `session_expired`, `session_completed`, `session_invalid` | Session older than its TTL, already used, or bad token | Start again: open a new session |
| `insufficient_balance` | Live key, the prepaid wallet is empty (402) | Try later |
| `network` | No connection after three tries | A button to send again (the same photos) |
| `camera_denied`, `camera_unavailable` | No permission or no camera | Retry, and a button to the phone's settings |
| `capture_failed`, `file_unreadable` | The photo could not be taken or the picked file read | Retry |
| `service_busy` | VerifNer is overloaded (503); the SDK already waited about 30 s | A button to send again (the same photos) |
| `business_verification_required` | The organisation's own verification is not finished (live mode) | Try later |
| `unauthorized` | The client token does not match the session | Start again: open a new session |
| `insecure_api_url` | A release build was given an `http://` `apiUrl`; nothing was sent | Use the `https://` address (`http://` works in development builds only) |
| `http_<status>` | Any other API error without a code of its own | A button to send again |

`code` is typed as `VerifNerErrorCode`; new codes may be added, so keep a
default branch when you switch on it.

## Headless use

The API client works without the UI, for apps that build their own screens:

```ts
import { createClient } from '@verifner/react-native';

const vn = createClient({ apiUrl, sessionId, clientToken });
const session = await vn.session();                        // mode, status, branding, training
const issue = await vn.precheck(frontUri, 'cni', 'front'); // 'ok', an issue, or null
const key = await vn.mrzKey(backUri);                     // the chip key read from the MRZ, or null
const out = await vn.verify(
  { front, back, selfie },                                 // local file URIs or { uri, width, height }
  {
    onProgress: (f) => {},                                 // 0 to 1
    onRetry: (attempt, reason) => {},                      // reason: 'network' | 'busy'
    signal: controller.signal,                             // stop the upload and its retries
  },
);
if (out.ok) out.result?.verdict; else out.error.code;
```

`precheck` answers null when it gives up after 7 s; pass
`{ onTimeout }` to know the link is slow. While VerifNer answers 503,
`verify` waits and tries again (`busyAttempts`, default 6, `busyWaitMs`,
default 5 s): about 30 s in all.

`verify` retries 5xx answers and dropped connections (1 s, 2 s; three tries
in all) and never retries a 4xx. It has no fixed time limit, since a slow
connection can take minutes and still get there: a try is given up when it
sends nothing for 30 s (`timeoutMs`) or after 5 minutes in all
(`maxUploadMs`). Once the progress reaches 100 % only the 5 minutes count,
since the bytes may still be waiting in the phone's buffers;
`responseTimeoutMs` sets a shorter wait for the answer if you want one. If a retry finds the session already completed, the try
before it went through and only its answer was lost: `verify` returns
`{ ok: true, result: null }`. Pass `signal` (an `AbortSignal`) to stop an
upload and its retries; `verify` then rejects with an `AbortError`.
`session()` throws `VerifNerApiError` (`code`, `status`) on an API error and
`NetworkError` when the API cannot be reached. Send JPEGs of about 1600 px on
the long edge: the flow crops and compresses its own photos the same way.

## Another camera library

`camera` takes any object with this shape (`CameraAdapter`):

```ts
interface CameraAdapter {
  requestPermission(): Promise<boolean>;
  // forwardRef component; fill `style` with the preview in "cover" mode
  View: ComponentType<{ facing: 'back' | 'front'; active: boolean; style; onReady?(); onError?(code) } & RefAttributes<CameraHandle>>;
}
interface CameraHandle {
  takePhoto(): Promise<{ uri; width; height }>;    // size as displayed (EXIF applied)
  takeSnapshot?(): Promise<{ uri; width; height }>; // low-res preview frame; enables the live quality gate
}
```

`src/adapters/vision-camera.tsx` is the reference (about 60 lines). Without
`takeSnapshot` the shutter is simply always available.

## NFC chip reading (optional)

Passports and ID cards with a chip carry a copy of their data signed by the
issuing state. With the NFC reader turned on, add one prop:

```tsx
<VerifNerFlow {...} nfc="optional" />   // or nfc="required"
```

After the document photos the flow then asks the person to hold the phone on
the document, reads the chip, and sends it with the photos; the API checks
the state's signature. Never for the paper CNI, which has no chip. The flow
checks the phone itself: the person is never asked whether it has NFC.

| Phone | `'optional'` (or `true`) | `'required'` |
|---|---|---|
| NFC on | chip step; the person may go on without the chip | chip step, no way round it |
| NFC turned off (Android) | « Activez le NFC », a button to the settings; the step goes on by itself once NFC is on; or go on without | the same, without going on |
| No NFC reader | no chip step: photos only | « Ce téléphone ne peut pas lire la puce », with a close button when `onExit` is given |

The chip step says where the phone reads (the middle of the back on
Android, the top of an iPhone) and where the chip is (a passport's cover, the
card's centre). After three failed readings, going on without the chip
becomes the main button (`'optional'`), or a tip to slide the phone or take
off its case (`'required'`). A chip that refuses the key reopens the key
for checking.

The person's choice is not the decision: with `'optional'`, your server or
a Flux rule decides what a verification without `chip_authenticity` is
worth.

The reader is the package's only native code and is **off by default**: it
is compiled only when the app asks for it. Turning it on (one line per
platform, plus the iOS NFC capability), headless use and status are in
[docs/nfc.md](docs/nfc.md).

## Data and privacy

What leaves the phone, and only to `apiUrl`, with the session's client token:

- the document photos (front, and back for a card), cropped and compressed;
- the selfie and, with `liveness`, up to twelve small frames (320 px) of
  the head turning;
- with `nfc`, the files read from the chip (EF.SOD, DG1, DG2), as they are;
- with `precheck`, a smaller copy of each document photo, which VerifNer
  checks and does not store.

What stays on the phone: the photos the flow writes to the app's cache until
it is done with them. With `removeFile` it deletes each one at once; without
it they stay until the OS clears the cache. On Android 7 to 10 the cropped
copies may sit in the app's external cache, which apps holding the storage
permission can read on those versions; the
[security assessment](docs/security/masvs.md) explains this.

The SDK sends no analytics, no crash reports and no device identifiers, and
calls no other server. The flags of the country picker come from
cdn.verifner.com unless `flags` says otherwise, and `faceModel` downloads
nothing unless you give it a URL. The consent line links to your privacy
notice when the console's branding sets one.
What VerifNer keeps, and for how long, is in the
[data retention reference](https://docs.verifner.com/reference/data-retention).
How the SDK stands against OWASP MASVS (MAS-L1), and what your app must do:
[docs/security/masvs.md](docs/security/masvs.md).

## What the SDK does for you

- **Live quality gate**, a few times a second: the region under the guide is
  scored for sharpness (Laplacian variance), glare and darkness with the
  same thresholds as the web SDK and the API's blur gate. The shutter lights
  up green when the view is clean and steady; it works anyway after 8 s, so
  no phone is ever blocked.
- **Photo check** on the review screen: VerifNer's vision model says what is
  wrong (« C'est le verso : photographiez le recto »). About 2 s, never
  blocking, not stored or billed.
- **Crop** to the guide with a small margin, **resize** to 1600 px on the
  long edge, **JPEG** stepped down from 0.85 to 0.6 until it fits about
  300 KB.
- **Retries** on bad networks, with progress while uploading.
- **Android back** walks back through the screens.

## What the alpha does not do yet

Compared with `@verifner/web` 0.6:

- **No Satoshi by default**: the system font, or `fontFamily`.
- **No console preview mode** (`preview`).
- **Live quality uses preview snapshots** (`takeSnapshot`), which costs
  more battery than frame processors and writes temporary files the OS
  clears. A frame-processor path is planned.
- **Not yet validated on a range of devices**, and not yet run on an
  iPhone: please report a device where the cropped photo is off.
- Only `react-native-vision-camera` 4 ships an adapter (5 is a different
  API); Expo Camera can be wrapped with the adapter interface above.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the development workflow and
[CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) for how we work together. Report
security issues privately, as described in [SECURITY.md](./SECURITY.md).
Never put a key, a client token, an identifier or a real identity document in
an issue or a pull request.

```sh
npm install
npm run typecheck
npm run lint
npm test            # Jest: quality gates, crop geometry, flow, client, pixels, theme
npm run build       # lib/module + lib/typescript (react-native-builder-bob)
```

Until 0.1.0, `npm install @verifner/react-native` installs the newest alpha.

## Licence

MIT.
