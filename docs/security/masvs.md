# OWASP MASVS self-assessment

How `@verifner/react-native` stands against the
[OWASP Mobile Application Security Verification Standard](https://mas.owasp.org/MASVS/)
(MASVS 2.1), at the **MAS-L1** testing profile. MAS-L1 is the baseline that
every app handling sensitive data should meet.

This is a self-assessment, written from the source code. It is not a
certification, and no third party has audited it. It covers the SDK only:
it does not cover the app that embeds it or the VerifNer API. An app passes
MASVS as a whole, so each control below says what the SDK does and what
remains for the integrating app.

Assessed version: 0.1.0-alpha.3.

## Summary

| Group      | MAS-L1 status for the SDK                                                                         | Left to the integrating app                                   |
| ---------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| STORAGE    | Met on iOS and Android 11+ when the app passes `removeFile`; **a gap on Android 7 to 10** (below) | Pass `removeFile`; keep its own backups free of identity data |
| CRYPTO     | Met: the SDK does no cryptography of its own                                                      | Nothing                                                       |
| AUTH       | Met                                                                                               | Keep the secret key on its server                             |
| NETWORK    | Met (HTTPS only in release builds)                                                                | Do not allow cleartext traffic in release builds              |
| PLATFORM   | Met                                                                                               | Nothing                                                       |
| CODE       | Met                                                                                               | Keep the SDK and its peer dependencies up to date             |
| RESILIENCE | Out of the L1 profile, and out of the SDK's design                                                | Nothing for L1                                                |
| PRIVACY    | Met                                                                                               | Tell the person why they are verified                         |

## MASVS-STORAGE

**STORAGE-1: the app securely stores sensitive data.**

The SDK stores nothing durable. It uses no preferences, keychain, database
or AsyncStorage, and it saves no data between sessions.

Photos are the only files it handles: the document shots, the selfie, the
liveness frames and the cropped uploads.

- **Where they live:**
  - **Camera shots:** the camera library writes the shots, snapshots and
    liveness frames to the app's private cache: `cacheDir` on Android, the
    temporary directory on iOS.
  - **Cropped copies, on iOS:** the image editor writes them to the app's
    private `Caches` directory.
  - **Cropped copies, on Android:** the image editor
    (`@react-native-community/image-editor`, up to 5.1.2) picks whichever of
    the internal and the **external** app cache
    (`Android/data/<app>/cache`) has more free space. It has no option to
    choose.
- **Who can read them:** other apps cannot read the private locations. Since
  Android 11, other apps cannot read the external app cache either. On
  **Android 7 to 10**, an app holding the storage permission can read it, so
  a cropped photo of the document or the face may be readable there until it
  is deleted. This is the one gap against MAS-L1; see the open items.
- **Backups:** Android Auto Backup leaves out cache directories, and iOS
  leaves the temporary and `Caches` directories out of iCloud and device
  backups.
- **Deletion:** the flow deletes each file as soon as it is done with it
  (`src/files.ts`): a refused shot at once, the uploads after sending, and
  everything when the flow closes.
- **What the app must do:** React Native has no file API of its own, so
  deletion uses the app's `removeFile` prop (one line with `expo-file-system`
  or `react-native-fs`). Without it, the files stay until the system clears
  the cache, and a development build warns about this. On Android, the image
  editor also empties its own cropped files each time the app starts.

Other data stays in memory only and is dropped when the flow closes:

- the session id and client token;
- the MRZ key read for the chip;
- the chip's files;
- the result shown to the person.

**STORAGE-2: the app prevents leakage of sensitive data.**

- **Logs:** the SDK writes one log line, a development-only warning when
  `removeFile` is missing. It never logs a token, an image, an MRZ or a
  field read from a document. The SDK's own native code (the NFC module)
  logs nothing. What the chip libraries it calls log (JMRTD on Android,
  NFCPassportReader on iOS) has not been checked yet; see the open items.
- **Clipboard and screenshots:** nothing is copied to the clipboard. The SDK
  does not block screenshots; that is the app's choice (`FLAG_SECURE` on
  Android).
- **Errors:** the errors passed to `onError` carry a code and a message,
  never personal data.

## MASVS-CRYPTO

**CRYPTO-1 and CRYPTO-2: strong cryptography and key management.**

The SDK implements no cryptography and holds no long-lived key.

- **Transport:** TLS comes from the operating system's network stack.
- **Chip access:** reading the chip uses ICAO 9303 access control (PACE,
  then BAC). It is implemented by JMRTD and Bouncy Castle on Android and by
  NFCPassportReader on iOS. The key is derived from the MRZ for the duration
  of one read.
- **No decision on the phone:** the phone does not verify the chip's
  signatures. It sends the raw files to the API, which does passive
  authentication on the server (`docs/nfc.md`).

## MASVS-AUTH

**AUTH-1: secure authentication and authorization.**

- **The secret key never reaches the app.** The integrator's server opens
  the session with its secret key. The SDK only ever receives a session id
  and a client token. No option of the SDK accepts a secret key.
- **The client token is narrow:** it is valid only for its own session's
  routes, for 15 minutes, and the session closes once a verification is
  accepted.
- **The verdict is not decided in the app.** The result the app shows is for
  display only. The integrator decides from the webhook or from
  `GET /v1/sessions/:id` on its server, so a modified app cannot approve
  itself.

AUTH-2 (local authentication) and AUTH-3 (step-up authentication) do not
apply: the SDK has no local sign-in, and AUTH-3 is outside MAS-L1.

## MASVS-NETWORK

**NETWORK-1: the app secures all network traffic.**

- **HTTPS only:** a release build sends nothing to an `apiUrl` that does not
  start with `https://`. Every call fails with `insecure_api_url` before any
  photo or token is sent (`insecureApiUrl` in `src/api/client.ts`).
  Development builds also accept `http://`, for a local API.
- **Few destinations:** API calls go only to `apiUrl`. The country picker's
  flag images load over HTTPS from cdn.verifner.com unless the `flags` prop
  points elsewhere, and `faceModel` downloads nothing unless the app gives it
  a URL. There are no analytics, no crash reporting and no other endpoints.
- **The operating system enforces it too:** for apps that target Android 9
  (API 28) or newer, Android refuses cleartext traffic unless the app allows
  it, and iOS App Transport Security does the same.

**NETWORK-2 (certificate pinning) is outside MAS-L1.** The SDK does not pin
certificates: pinning in a library breaks every app that embeds it whenever
the API's certificate rotates.

## MASVS-PLATFORM

**PLATFORM-1: secure use of IPC mechanisms.**

- **No IPC surface:** the SDK registers no activity, service, broadcast
  receiver, content provider or deep link. Its Android manifest is empty.
- **Links opened:**
  - the system settings (camera permission, NFC);
  - the organisation's privacy policy, from the session's branding, which is
    opened only when it is an `https://` link.

**PLATFORM-2: secure use of WebViews.** The SDK uses no WebView.

**PLATFORM-3: secure use of the user interface.** Nothing sensitive is
shown beyond what the person is photographing. The result screen never
shows the reasons for a verdict.

## MASVS-CODE

**CODE-1: up-to-date platform.** Android 7.0 (API 24) or newer; iOS at React
Native's minimum, 15.1 or newer with the NFC reader.

**CODE-2 (forced updates) is outside MAS-L1.** It belongs to the app in any
case.

**CODE-3: no components with known vulnerabilities.**

- **Dependencies:** one runtime dependency (`jpeg-js`). The rest are
  peer dependencies that the app chooses and updates.
- **Checks:** `npm audit --omit=dev` reports no known vulnerability. Dependabot
  watches the npm dependencies and the GitHub Actions, and CI runs on every
  change.
- **Releases:** packages are published from CI through npm trusted
  publishing, after lint, typecheck and tests.

**CODE-4: untrusted input is validated.** Everything the API returns is
read defensively:

- unknown fields are ignored and unknown error codes fall back to a generic
  error;
- a branding colour that is not a `#RRGGBB` value is ignored;
- the privacy link must be `https://`;
- chip files are passed through untouched to the API and never parsed on
  the phone beyond what the reader needs.

## MASVS-RESILIENCE

Out of the MAS-L1 profile (it is the separate MAS-R profile), and out of the
SDK's design on purpose. Every decision is made on the server:

- the face match, liveness and document checks run in the API;
- the chip's signatures are verified by the API;
- the verdict is read by the integrator's server.

A tampered app can at most send other photos, which the API then judges like
any others. It cannot change a verdict.

## MASVS-PRIVACY

- **PRIVACY-1, minimal access:** the camera, and NFC only when the app turns
  the chip reader on. No location, contacts, storage or microphone.
- **PRIVACY-2, no identification beyond the purpose:**
  - no advertising identifiers;
  - no device fingerprinting;
  - no analytics.
- **PRIVACY-3, transparency:** the welcome screen's consent line says what
  the photos are used for, and links the organisation's privacy policy when
  it has one. When the organisation allows model training, the line says so.
  An organisation that turns the welcome screen off in the console takes on
  that notice in its own app.
- **PRIVACY-4, user control:** the person can stop at any step. A photo goes
  to the API only once they have taken it: the photo check on the review
  screen, then the upload. Deletion and access requests go to the
  organisation that asked for the verification, under its own policy.

## Open items

- **Cropped photos on Android 7 to 10:** the image editor may write them to
  the external app cache, which apps holding the storage permission can read
  on those versions. Two ways to close it:
  - crop in the SDK's own native module, into the private cache (native code
    to discuss first, per `AGENTS.md`);
  - an option upstream in the image editor to keep files in the internal
    cache.
- **Automatic deletion:** deleting the photos without `removeFile` would
  need a small native module. It is not built yet.
- **Chip library logging:** what JMRTD (Android) and NFCPassportReader (iOS)
  write to the system log during a read has not yet been checked on a
  device.
- **iPhone testing:** the iOS build compiles but has not yet been run on an
  iPhone.
- **Penetration testing:** an independent penetration test belongs to the
  MAS-L2 profile and has not been done.
