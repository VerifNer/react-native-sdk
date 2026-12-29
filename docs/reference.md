# Reference

[← README](../README.md) · **English** · [Français](reference.fr.md)

- [Props](#props): [your colours and fonts](#your-colours-and-fonts), [gallery](#gallery)
- [Errors shown in the app](#errors-shown-in-the-app)
- [Headless use](#headless-use)
- [Another camera library](#another-camera-library)
- [NFC chip reading](#nfc-chip-reading-optional)
- [Data and privacy](#data-and-privacy)
- [What the SDK does for you](#what-the-sdk-does-for-you)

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
| `fontFamily` | string | Figtree or the system font | A font registered in your app; shorthand for `appearance.fonts.regular`. See [Fonts](#fonts) |
| `branding` | object | | Deprecated: use `appearance`. Only `color` and `theme` still apply. The logo, texts and button shape are set in the console (Personnalisation, Entreprise plan) and arrive with the session |
| `autoCapture` | boolean | `false` | Document photos take themselves once sharp and steady. By default the person taps a shutter that lights up when the view is right |
| `precheck` | boolean | `true` | On "Vérifiez la photo", VerifNer's vision model says what to fix (wrong side, cut off, glare…). Advice only, never blocking. It gets a lighter copy of the photo (at most 1024 px, quality 0.6), and once a check has gone unanswered for 7 s the next ones are skipped, so a slow connection keeps its bandwidth for the upload |
| `liveness` | boolean | `true` | After the selfie, the person turns their head left and right in a random order (about 6 s) while the camera takes small frames, sent with the selfie for the API's liveness check: a printed photo or a screen cannot follow. Needs the selfie and a camera adapter with `takeSnapshot` |
| `faceModel` | `'builtin'` \| string \| `false` | `'builtin'` | The selfie's face detector: the camera asks for one face, near enough, centred in the oval. `'builtin'` uses the cascade that ships in the package (about 330 KB of JavaScript, no download); a URL loads another one (given up after 10 s, tried again on the next selfie); `false` keeps only the sharpness and light checks. A cascade that cannot load just drops the face checks |
| `country` | string | Niger | The issuing country picked at first, alpha-3 (`'SEN'`) or alpha-2 |
| `countries` | string[] | every country | The countries the person may choose from. A passport is offered for each, an identity card only where VerifNer reads it (Niger, Mali, Burkina Faso, Senegal, Côte d'Ivoire, Ghana). With one country the picker is not shown |
| `flags` | string \| `false` | cdn.verifner.com | Base URL of the round flags (`<url>/sn.svg`), or `false` for the country code in a disc |
| `nfc` | `boolean \| 'off' \| 'optional' \| 'required'` | `'off'` | After the document photos, read the document's chip over NFC and send it with them. `true` is `'optional'`. Needs the native reader turned on ([docs/nfc.md](nfc.md)). See [NFC chip reading](#nfc-chip-reading-optional) |
| `showVerdict` | boolean | `false` | Show the verdict (verified, in review, not confirmed), never its reasons. By default: "Vérification envoyée" |
| `pickImage` | `() => Promise<ImageFile \| null>` | | Offer the gallery for document photos (never the selfie) |
| `removeFile` | `(uri: string) => unknown` | | Deletes a local file. Strongly recommended: the flow writes photos of the document and the face to the app's cache (camera shots, the quality gate's snapshots, the uploads) and deletes each one as soon as it is done with it. One line with your file library, e.g. `(uri) => RNFS.unlink(uri.replace('file://', ''))` or, with `expo-file-system`, `(uri) => new File(uri).delete()` |
| `onComplete` | `(result) => void` | | `{ id, verdict, score, document_type, latency_ms, created_at }`, or null when the photos went through but the answer was lost |
| `onError` | `({ code, message }) => void` | | An error shown to the person |
| `onStep` | `(step) => void` | | `intro`, `document`, `prepare`, `front`, `back`, `chip`, `selfie`, `review`, `uploading`, `result`, `error` |
| `onExit` | `() => void` | | Adds a close button on the first screen (top left, where later screens have back), on the last screen and on errors, and handles Android's back on the first screen |
| `style` | ViewStyle | | Style of the root view |

The flow fills its parent (`flex: 1`); keep it clear of the system bars as in [step 4](integration.md#step-4-show-the-flow).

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
      medium: 'Inter-Medium',       // weights 500 and 600: titles and buttons
      heading: 'SpaceGrotesk-Medium', // screen titles
    },
  }}
/>
```

The logo, the texts and the button shape are the console's branding
(Entreprise plan), sent with the session; your colours apply over its colour.

#### Fonts

The flow draws two weights: 500 (medium) for titles, buttons and short
labels, 400 (regular) for everything else. Which font it uses:

1. **Yours**, when you give `appearance.fonts` or `fontFamily`, exactly as
   given: `medium` for the 500 texts, `regular` for the rest, `heading` for
   screen titles. `bold` (700 and above) is accepted, but no text of the flow
   is drawn that heavy. On Android each weight of a custom font is a family
   of its own, so name one per weight, as registered in your app (with Expo,
   the names given to `useFonts`). With `regular` alone, the titles ask the
   system for a medium weight of it.
2. **Figtree**, VerifNer's font (SIL Open Font License 1.1, in the package's
   `assets/fonts`), when the app has it built in. The Expo plugin embeds it
   at prebuild (option `font`, on by default), and the flow finds it in the
   list of fonts Expo reads from the app (`UIAppFonts` on iOS,
   `assets/fonts/` on Android; Expo SDK 51 and later). In a bare React Native
   app, or to be explicit, embed the two files yourself and pass
   `appearance={{ fonts: 'figtree' }}`.
3. **The system font** otherwise. The flow never asks for a font the app
   does not have: iOS reports an unknown font family as an error.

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

The reader is **off by default**: it is compiled only when the app asks for
it. Turning it on (one line per
platform, plus the iOS NFC capability), headless use and status are in
[docs/nfc.md](nfc.md).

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
it they stay until the OS clears the cache. Every file is in the app's
private cache, which no other app can read; the SDK's own cropped copies are
also deleted each time the app starts. The
[security assessment](security/masvs.md) has the details.

The SDK sends no analytics, no crash reports and no device identifiers, and
calls no other server. The flags of the country picker come from
cdn.verifner.com unless `flags` says otherwise, and `faceModel` downloads
nothing unless you give it a URL. The consent line links to your privacy
notice when the console's branding sets one.
What VerifNer keeps, and for how long, is in the
[data retention reference](https://docs.verifner.com/reference/data-retention).
How the SDK stands against OWASP MASVS (MAS-L1), and what your app must do:
[docs/security/masvs.md](security/masvs.md).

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
