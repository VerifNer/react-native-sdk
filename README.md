# @verifner/react-native

[![npm](https://img.shields.io/npm/v/@verifner/react-native)](https://www.npmjs.com/package/@verifner/react-native)
[![CI](https://github.com/VerifNer/react-native-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/VerifNer/react-native-sdk/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

**English** · [Français](./README.fr.md)

> **Alpha.** The API may change before 0.1.0: read the
> [changelog](./CHANGELOG.md) before upgrading, and see
> [what the alpha does not do yet](#what-the-alpha-does-not-do-yet).

Guided identity capture for the VerifNer verification API in a React Native
app: document front (and back for a CNI), selfie, live quality gates,
compression for 3G, upload with a short-lived client token. The React Native
counterpart of [`@verifner/web`](https://docs.verifner.com/guides/web-sdk):
same session flow, same screens, same French and English copy.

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

## Requirements


| | Supported | Tested |
|---|---|---|
| React Native | 0.74 or newer | 0.81, new architecture (Expo SDK 54) |
| React | 18.2 or newer | 19.1 |
| Android | 7.0 (API 24) or newer | Pixel phones |
| iOS | React Native's minimum; 15.1 or newer with the NFC reader | Builds; not yet run on an iPhone |
| Expo | Development builds. Expo Go cannot load the camera library | SDK 54 |
| `react-native-vision-camera` | 4.6 or newer within 4.x. 5 is a different API | 4.7 |

## Quick start

**1. Install.** React Native CLI:

```sh
npm install @verifner/react-native react-native-vision-camera@^4.6 \
  react-native-svg
cd ios && pod install
```

then add the camera permission (`NSCameraUsageDescription` on iOS,
`android.permission.CAMERA` on Android). Expo, in a development build:

```sh
npx expo install @verifner/react-native react-native-vision-camera \
  react-native-svg
```

with `"plugins": ["@verifner/react-native"]` in `app.json`, which writes the
permission for you and embeds VerifNer's font, Figtree, which the flow then
uses (the system font otherwise, or yours: `fontFamily`, `appearance.fonts`). Details: [steps 2 and 3](docs/integration.md#step-2-install-the-sdk).

**2. Your server opens a session** with your secret key, and gives the app
only its `id` and `client_token`:

```js
app.post('/kyc/session', async (req, res) => {
  const r = await fetch('https://api.verifner.com/v1/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.VERIFNER_API_KEY}`, // vn_test_… or vn_live_…
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ reference: req.user.id }),
  });
  const s = await r.json(); // keep s.id with the customer
  res.json({ sessionId: s.id, clientToken: s.client_token });
});
```

**3. Your app shows the flow:**

```tsx
import { VerifNerFlow } from '@verifner/react-native';
import { visionCamera } from '@verifner/react-native/vision-camera';

<VerifNerFlow
  sessionId={session.sessionId}
  clientToken={session.clientToken}
  apiUrl="https://api.verifner.com"
  camera={visionCamera}
  lang="fr"
  style={{ paddingTop: insets.top, paddingBottom: insets.bottom }} // from useSafeAreaInsets()
  onComplete={() => navigation.replace('KycPending')} // photos received, not "verified"
  onExit={() => navigation.goBack()}
/>
```

**4. Your server reads the verdict** from the
[webhook](https://docs.verifner.com/guides/webhooks) (or
`GET /v1/sessions/:id`): `verified`, `review` (a person on your team decides,
and `final_verdict` follows) or `rejected`.

The [integration guide](docs/integration.md) walks through each step with
complete code, then testing on a real phone and going live.
[`example/`](example/README.md) is a whole app and server built this way.

## Documentation

- [Integration guide](docs/integration.md): server, app, verdict, testing,
  going live, troubleshooting
- [Reference](docs/reference.md): [props](docs/reference.md#props),
  [colours and fonts](docs/reference.md#your-colours-and-fonts),
  [errors](docs/reference.md#errors-shown-in-the-app),
  [headless use](docs/reference.md#headless-use),
  [another camera library](docs/reference.md#another-camera-library)
- [NFC chip reading](docs/nfc.md) (optional, off by default)
- [Security assessment](docs/security/masvs.md) (OWASP MASVS, MAS-L1)
- [Changelog](./CHANGELOG.md)

## Data and privacy

The photos, the selfie (with its liveness frames) and, with NFC, the chip's
files go only to `apiUrl`, with the session's client token. The SDK sends no
analytics, no crash reports and no device identifiers. Pass `removeFile` so
the flow deletes each photo from the app's cache as soon as it is done with
it. Every file stays in the app's private cache. Details:
[Data and privacy](docs/reference.md#data-and-privacy). What VerifNer keeps,
and for how long: [data retention](https://docs.verifner.com/reference/data-retention).

## What the alpha does not do yet


Compared with `@verifner/web` 0.6:

- **No console preview mode** (`preview`).
- **Live quality uses preview snapshots** (`takeSnapshot`), which costs
  more battery than frame processors and writes temporary files the OS
  clears. A frame-processor path is planned.
- **Not yet validated on a range of devices**, and not yet run on an
  iPhone: please report a device where the cropped photo is off.
- Only `react-native-vision-camera` 4 ships an adapter (5 is a different
  API); Expo Camera can be wrapped with the [camera adapter](docs/reference.md#another-camera-library).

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

MIT. The Figtree font files in `assets/fonts/` are under the SIL Open Font
License 1.1, whose text travels with them (`assets/fonts/OFL.txt`).
