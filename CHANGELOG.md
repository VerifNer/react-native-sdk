# Changelog

## Unreleased

- **Breaking:** the package exports only its supported API: the flow and
  its types, the API client, the camera adapter types, NFC reading, and
  `version`. The internal helpers exported until now (quality gates, crop
  geometry, `prepareUpload`, `t`, the face detector, liveness and country
  helpers, `DEFAULT_FACE_MODEL_URL`, `PRECHECK_TIMEOUT_MS`) are gone.
- `session()` throws `VerifNerApiError` (with `code` and `status`) when the
  API answers with an error. `VerifNerErrorCode` types the `code` of
  `onError`; `RetryReason`, `LivenessBurst` and `Direction` are exported for
  the client's options.
- `verify` takes a `signal`: aborting stops the upload and any retry still to
  come. The flow aborts its upload when it unmounts; before, the retries went
  on for about 30 s while the photos they read were being deleted.
- Fixed: a double tap on the last button, or Retry while a send was on its
  way, could start two uploads to the same session.
- Fixed: switching the language in the flow fetched the session again each
  time. A new `lang` from the app now switches the flow's language.
- Fixed: when a crop failed half-way, the photo of the earlier try stayed in
  the cache.
- Android NFC: the reader starts and stops on the main thread, and its
  worker thread is stopped when the app reloads.
- In development, a warning says when `removeFile` is missing.
- Fixed: the text on the accent colour (buttons, progress) was white on
  any colour of luminance up to 0.55, so orange, green or sky blue accents
  got white text at about 2:1. It is now white or near-black, whichever
  contrasts more: dark accents keep white, VerifNer's blue included.
  `onAccent` still sets it by hand.
- `nfc` takes a policy: `'optional'` (what `true` means) or `'required'`.
  With `optional` the person may go on without the chip; with `required`
  there is no way round it, and a phone without a reader stops at « Ce
  téléphone ne peut pas lire la puce ». NFC turned off on Android now gets
  « Activez le NFC » with a button to the settings, and the step goes on by
  itself once it is on (before, the step was silently left out). The step
  says where the phone reads and where the chip is, and after three failed
  readings offers going on without the chip first. `NfcPolicy` is exported.
- The chip step shows where to hold the phone: an illustration of the back
  of the phone on the document, its reader in the middle (Android) or at the
  top (iPhone), on a card or a closed passport. Theme colours only.
- Fixed: with the vision-camera adapter, a document shot with the phone held
  flat or tilted could come out turned and cut, losing the MRZ on the back.
  Photos now follow the screen (`outputOrientation="preview"`), so the crop
  is always what the frame showed.
- Under a document's frame, a line asks to turn the phone or the card until
  it fills the frame.
- Fixed: with `removeFile` passed as an inline function, a re-render of the
  app deleted the photos waiting to be sent, and sending failed as « Pas de
  connexion ». The flow now reads `removeFile` when it deletes.
- `appearance` puts the flow in the app's colours and fonts, on every plan:
  `colors` (accent, text on it, background, surface, border, three text
  tones), `darkColors` for the dark theme, and `fonts` by weight (`regular`,
  `medium`, `bold`, `heading`), since on Android each weight of a custom font
  is a family of its own. The app's colours apply over VerifNer's and over
  the console branding's colour.
- **Breaking:** the `branding` prop is deprecated and keeps only `color` and
  `theme`. The logo, texts, button shape and screen switches now come only
  from the console's branding (Entreprise plan), sent with the session;
  before, the prop replaced it entirely, and with it the console's.
- The photo check sends a lighter copy of the photo (at most 1024 px,
  quality 0.6, the uploads' own floor) instead of the upload itself: the API
  shrinks what it gets to 1024 px before asking the model, so the advice is
  the same and a slow connection sends much less. The copy is always
  re-encoded, since a document cropped from the camera is often under
  1024 px already. On a link at about 8 KB/s the full photo (about 206 KB)
  took 33 s, long after its answer was given up at 7 s, and overlapped the
  real upload. The copy is deleted once sent.
- Once a photo check has been given up after 7 s, the flow skips the next
  ones (the back of a card): the link is slow, and the upload that matters
  gets the bandwidth. `client.precheck` takes `{ onTimeout }` to tell a
  timeout from other failures.
- Uploads no longer have a fixed 60 s limit, which a slow connection could
  reach while still sending (56 s for one side, a selfie and liveness at about
  13 KB/s). A try is now given up when it sends nothing for 30 s
  (`timeoutMs`, which used to be the total) or past 5 minutes
  (`maxUploadMs`). Once the progress reaches 100 % only the 5 minutes count:
  in a test on a slow link the progress hit 100 % as soon as the bytes were
  buffered, a 60 s wait for the answer then gave up on an upload still on its
  way, and the photos were sent three times. `responseTimeoutMs` sets a
  shorter wait for the answer when wanted.
- A late timeout no longer turns a success into an error: when a try failed
  on the network and the retry finds the session already completed
  (409 `session_completed`), the first try went through. `verify` returns
  `{ ok: true, result: null }`, the flow shows « Vérification envoyée » and
  calls `onComplete(null)`. **Breaking for TypeScript:** `onComplete` and
  `VerifyOutcome` now type `result` as `VerificationResult | null`.
- The selfie's face detector ships in the package: on a slow connection the
  240 KB cascade took minutes to download (React Native's `fetch` resolves
  only once the whole body is in), so the face checks never came on.
  `faceModel` now defaults to `'builtin'`, pico's `facefinder` cascade (MIT)
  carried as base64 in `core/facefinder-data.ts`, written by
  `scripts/facefinder.mjs` from a pinned commit and checked by its sha256:
  the same file as cdn.verifner.com's. This adds about 330 KB of JavaScript
  to the bundle. A URL still loads another cascade, now given up after 10 s
  (`FACE_MODEL_TIMEOUT_MS`); a failed load is no longer kept, so the next
  selfie tries again. `DEFAULT_FACE_MODEL_URL` is deprecated in favour of
  `BUILTIN_FACE_MODEL` and `FACE_MODEL_URL`.

## 0.1.0-alpha.1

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

## 0.1.0-alpha.0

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
