# Changelog

Every change an integrator can see, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/): until 0.1.0, an alpha may break
the API, and the **Breaking** section says how.

## [Unreleased]

### Added

- A close button on the first screen, top left where later screens have
  back, when the app gives `onExit`: until now only Android's back left the
  welcome screen, and iOS had no way out of it.
- Figtree, VerifNer's font for the mobile SDKs (SIL Open Font License 1.1),
  ships in the package (`assets/fonts`, Regular and Medium, with `OFL.txt`).
  The Expo plugin embeds it at prebuild (new option `font`, `true` by
  default; `false` embeds nothing), and the flow uses it when the app gives
  no font of its own and has it built in (read from Expo's list of the app's
  fonts, Expo SDK 51 and later). A bare React Native app embeds the files
  itself and passes `appearance={{ fonts: 'figtree' }}`. Otherwise the system
  font, as before: the flow never asks for a font the app lacks. **Run
  `npx expo prebuild` and make a new build** to get it.

### Changed

- Thinner text, two steps down: titles, buttons and short labels are drawn
  at 500 (were 700), everything else at 400 (was 500 or 600). This applies to
  your own fonts too: an app that gave `{ regular, medium, bold }` now sees
  `medium` on titles and buttons and `regular` elsewhere, and `bold` is no
  longer used; with `regular` alone, titles ask for a medium weight of it.
  Screen titles without `heading` take `medium` (was `bold`).
- The welcome screen shows an illustration (a document and a face in the
  capture frame) instead of the VerifNer mark when no branding logo is set.
  A branding logo, or its app name's initial, still shows. The « Sécurisé
  par VerifNer » line keeps the mark.
- The two text fields (country search, chip details) use the flow's font.

## [0.1.0-alpha.4] - 2026-12-28

### Breaking

- `@react-native-community/image-editor` is no longer needed: the SDK crops,
  scales and compresses photos with its own native module. Remove it from
  your app if nothing else uses it, and **rebuild the app** (`pod install`,
  or `npx expo prebuild` and a new development build): a JavaScript reload
  is not enough, since the module is native.

### Security

- Cropped photos are always written to the app's internal cache. The image
  editor picked the external app cache when it had more free space, which
  apps holding the storage permission could read on Android 7 to 10 (the
  known issue of 0.1.0-alpha.3). The SDK's cropped copies are also deleted
  each time the app starts.

### Added

- An Expo config plugin: `"plugins": ["@verifner/react-native"]` in
  `app.json` writes the camera permission on both platforms, so
  vision-camera's own plugin is no longer needed (and no microphone
  permission comes with it). `cameraPermission` sets the iOS text;
  `nfc: true` turns on the chip reader and writes its whole setup (build
  switches, iOS 15.1, the NFC capability and `Info.plist` keys).

### Documentation

- The README was split: a short front page, with the integration guide and
  the reference in `docs/`, in English and French.
- `react-native-safe-area-context` is no longer in the install command: the
  SDK does not use it. Any source of safe-area insets works.

## [0.1.0-alpha.3] - 2026-12-27

### Security

- A release build talks to the API over HTTPS only. Given an `http://`
  `apiUrl`, it sends nothing (no photo, no client token): the flow shows its
  session error and `onError` receives `insecure_api_url`, as do the client's
  `session()` and `verify()`. Development builds (`__DEV__`) still accept
  `http://`, for a local API.
- The organisation's privacy link on the welcome screen opens only when it is
  an `https://` link.
- `docs/security/masvs.md`: an OWASP MASVS (MAS-L1) self-assessment of the
  SDK, control by control, with what the integrating app must do.

### Documentation

- The README's "How it works" diagram is a drawn image, in light and dark
  versions, with French labels in the French README. npm did not render the
  Mermaid diagram it replaces.

### Known issues

- On Android 7 to 10, the image editor may write the cropped photos to the
  app's external cache, which apps holding the storage permission can read
  on those versions. The flow still deletes them with `removeFile`. See
  `docs/security/masvs.md`.

## [0.1.0-alpha.2] - 2026-12-27

### Breaking

- The package exports only its supported API: the flow and its types, the
  API client, the camera adapter types, NFC reading, and `version`. The
  internal helpers exported until now are gone: the quality gates, the crop
  geometry, `prepareUpload`, `t`, the face detector, the liveness and
  country helpers, `DEFAULT_FACE_MODEL_URL` and `PRECHECK_TIMEOUT_MS`.
- The `branding` prop is deprecated and keeps only `color` and `theme`. The
  logo, texts, button shape and screen switches come only from the console's
  branding (Entreprise plan), sent with the session; before, the prop
  replaced it entirely, and with it the console's. Use `appearance`.
- TypeScript: `onComplete` and `VerifyOutcome` type `result` as
  `VerificationResult | null` (see the lost-answer fix below).

### Added

- `appearance` puts the flow in the app's colours and fonts, on every plan:
  `colors` (accent, text on it, background, surface, border, three text
  tones), `darkColors` for the dark theme, and `fonts` by weight (`regular`,
  `medium`, `bold`, `heading`), since on Android each weight of a custom font
  is a family of its own. The app's colours apply over VerifNer's and over
  the console branding's colour.
- `nfc` takes a policy: `'optional'` (what `true` means) or `'required'`.
  With `optional` the person may go on without the chip; with `required`
  there is no way round it, and a phone without a reader stops at « Ce
  téléphone ne peut pas lire la puce ». NFC turned off on Android gets
  « Activez le NFC » with a button to the settings, and the step goes on by
  itself once it is on. After three failed readings the step offers going on
  without the chip first. `NfcPolicy` is exported.
- The chip step shows where to hold the phone: the back of the phone on the
  document, its reader in the middle (Android) or at the top (iPhone), on a
  card or a closed passport.
- Under a document's frame, a line asks to turn the phone or the card until
  it fills the frame.
- `VerifNerApiError` (`code`, `status`), thrown by `session()` when the API
  answers with an error. `VerifNerErrorCode` types the `code` of `onError`.
  `RetryReason`, `LivenessBurst` and `Direction` are exported for the
  client's options.
- `verify` takes a `signal`: aborting stops the upload and any retry still to
  come, and `verify` rejects with an `AbortError`.
- `precheck` takes `{ onTimeout }`, to tell a slow link from other failures.
- In development, a warning when `removeFile` is missing.

### Changed

- The selfie's face detector ships in the package: on a slow connection the
  240 KB cascade took minutes to download, so the face checks never came on.
  `faceModel` defaults to `'builtin'`, pico's `facefinder` cascade (MIT),
  generated by `scripts/facefinder.mjs` from a pinned commit and checked by
  its sha256. This adds about 330 KB of JavaScript. A URL still loads
  another cascade, given up after 10 s; a failed load is tried again on the
  next selfie.
- Uploads no longer have a fixed 60 s limit, which a slow connection could
  reach while still sending. A try is given up when it sends nothing for
  30 s (`timeoutMs`, which used to be the total) or past 5 minutes
  (`maxUploadMs`). Once the progress reaches 100 % only the 5 minutes count,
  since the bytes may still be in the phone's buffers; `responseTimeoutMs`
  sets a shorter wait for the answer.
- The photo check sends a lighter copy of the photo (at most 1024 px,
  quality 0.6) instead of the upload itself: the API shrinks what it gets to
  1024 px anyway, so the advice is the same and a slow connection sends much
  less. The copy is deleted once sent. Once a check has been given up after
  7 s, the flow skips the next ones, so the upload gets the bandwidth.
- The text on the accent colour (buttons, progress) is white or near-black,
  whichever contrasts more. A fixed cut-off put white text on orange, green
  or sky blue accents at about 2:1; dark accents, VerifNer's blue included,
  keep white. `onAccent` still sets it by hand.
- A new `lang` from the app switches the flow's language.

### Fixed

- With the vision-camera adapter, a document shot with the phone held flat
  or tilted could come out turned and cut, losing the MRZ on the back.
  Photos now follow the screen (`outputOrientation="preview"`), so the crop
  is what the frame showed.
- A late timeout turned a success into an error: when a try failed on the
  network and the retry found the session already completed
  (409 `session_completed`), the first try had gone through. `verify` now
  returns `{ ok: true, result: null }`, and the flow shows « Vérification
  envoyée » and calls `onComplete(null)`.
- With `removeFile` passed as an inline function, a re-render of the app
  deleted the photos waiting to be sent, and sending failed as « Pas de
  connexion ».
- Leaving the flow during an upload let its retries go on for about 30 s
  while the photos they read were being deleted. The flow now aborts its
  upload when it unmounts.
- A double tap on the last button, or Retry while a send was on its way,
  could start two uploads to the same session.
- Switching the language in the flow fetched the session again each time.
- When a crop failed half-way, the photo of the earlier try stayed in the
  cache.
- Android NFC: the reader starts and stops on the main thread, and its
  worker thread is stopped when the app reloads.

## [0.1.0-alpha.1] - 2026-12-22

- The issuing country, as in `@verifner/web`: the document screen shows the
  country with its round flag and « Changer » opens a list (search in French
  or English or by code, the countries nearby first, then all by name). A
  passport is offered for every country, an identity card where VerifNer
  reads it, with its own name (AES card, ECOWAS card, Ghana Card), and the
  paper card only for Niger; elsewhere « Pour ce pays, nous acceptons le
  passeport ». Options `country`, `countries` (one country hides the
  picker) and `flags`. Hermes has no `Intl.DisplayNames`, so the names ship
  in a table generated from ICU (`scripts/country-names.mjs`); flags come
  from cdn.verifner.com, only for the rows on screen.
- « Tenu ouvert : vos doigts au bord… » for a passport or the paper card,
  held in the hand rather than laid flat.
- Face checks on the selfie, as in `@verifner/web`: the web SDK's pico.js
  port (`core/face.ts`) scans what the person sees at 180 px and asks for one
  face, near enough and centred in the oval (« Rapprochez-vous un peu »…).
  The cascade loads once from cdn.verifner.com; `faceModel` points
  elsewhere or, with `false`, turns the checks off. If it cannot load, the
  selfie keeps the sharpness and light checks alone.
- Liveness, as in `@verifner/web`: after the selfie the camera stays open,
  an arrow asks the person to turn their head left and right in a random
  order (`liveness.ts` copied from the web SDK: 2.2 s a direction, a frame
  every 450 ms, 12 at most), and the 320 px frames go up with the selfie as
  the `liveness` field (only with three frames or more), so the API adds its
  `liveness` check. On by default; `liveness={false}` turns it off. The
  review screen adds « Vous avez suivi la flèche ». `verify` takes
  `liveness` for headless use. Android's snapshots copy the mirrored
  front-camera preview (`ImageFile.mirrored`), so their directions are sent
  swapped to match what the frames show.
- `removeFile`: the flow deletes every photo it writes to the app's cache
  (camera shots, the quality gate's snapshots, the tries of a compression,
  the uploads) as soon as it is done with it: snapshots right after they are
  scored, a retaken photo at once, the uploads once sent or abandoned, and
  everything when the flow closes. React Native has no file API, so the app
  passes one line with its file library; without it nothing is deleted, as
  before. A picture from `pickImage` is never deleted, only the flow's copy.
- A busy service (503 `service_busy`) is waited out for about 30 s, as in
  `@verifner/web`: six tries about 5 s apart with jitter, « Beaucoup de
  demandes en ce moment, merci de patienter… » under the progress, then an
  error that keeps the photos for another try. `onRetry` gets the reason
  (`busy` or `network`); `busyAttempts` and `busyWaitMs` tune it.
- `business_verification_required` shows the « service unavailable » screen,
  like `insufficient_balance`, which now also suggests contacting the
  organisation.
- The photo check's messages follow `@verifner/web`: advice in the
  conditional (« On dirait le verso… »), since the model can be wrong. The
  paper CNI is « tenue ouverte », held in the hand.
- NFC chip reading, off by default: `nfcAvailability`, `readChip`,
  `cancelChipRead`, `mrzKeyFromMrz`, and `chip` in `verify`. The first native
  code in the package (Android on JMRTD, iOS on NFCPassportReader), compiled
  only when the app sets `verifnerNfcEnabled=true` (Android) and
  `$VerifNerNfcEnabled = true` (iOS). See `docs/nfc.md`.
- `<VerifNerFlow nfc>` adds a chip step after the document photos: the key
  comes from the API (`client.mrzKey`, `POST /v1/sessions/{id}/mrz`) or a
  short form, and the chip goes out with the photos. `onStep` reports `chip`.
- Fix: on Android the selfie always ended in "capture failed". The
  vision-camera adapter saved it mirrored, a flipped EXIF orientation the
  image editor reads as "not rotated" and then cannot crop. Selfies are now
  saved unmirrored (`isMirrored={false}`); the preview is still a mirror.
- Fix: on Android the photo was cropped wider than the guide, so the document
  looked far away. The preview followed the 16:9 video stream while the photo
  is 4:3; the vision-camera adapter now enables video on iOS only, and the
  Android preview has the photo's shape.
- The example and the README wrap the flow in `react-native-safe-area-context`:
  React Native's own `SafeAreaView` leaves the flow under Android's system
  bars.

## [0.1.0-alpha.0] - 2026-10-03

First alpha: the `@verifner/web` 0.5 flow for React Native.

- `<VerifNerFlow>`: welcome, document choice (CNI, paper CNI, passport),
  preparation, camera with guide, photo review with the vision precheck,
  flip for the back of a CNI, selfie, sending with progress and retries,
  result, and an error screen for every failure. French and English.
- Live quality gate (sharpness, glare, darkness) on preview snapshots, with
  the web SDK's thresholds; the shutter unlocks after 8 s regardless.
- Crop to the guide, 1600 px, JPEG down to about 300 KB.
- Entreprise branding from the session (colour, logo, radius, theme, texts,
  progress and "Sécurisé par" switches), test-mode badge, training consent.
- `createClient` for headless use; `CameraAdapter` interface with a
  `react-native-vision-camera` 4 adapter.

[Unreleased]: https://github.com/VerifNer/react-native-sdk/compare/v0.1.0-alpha.4...HEAD
[0.1.0-alpha.4]: https://github.com/VerifNer/react-native-sdk/compare/v0.1.0-alpha.3...v0.1.0-alpha.4
[0.1.0-alpha.3]: https://github.com/VerifNer/react-native-sdk/compare/v0.1.0-alpha.2...v0.1.0-alpha.3
[0.1.0-alpha.2]: https://github.com/VerifNer/react-native-sdk/compare/v0.1.0-alpha.1...v0.1.0-alpha.2
[0.1.0-alpha.1]: https://github.com/VerifNer/react-native-sdk/compare/v0.1.0-alpha.0...v0.1.0-alpha.1
[0.1.0-alpha.0]: https://github.com/VerifNer/react-native-sdk/releases/tag/v0.1.0-alpha.0
