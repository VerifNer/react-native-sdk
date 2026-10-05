# Changelog

## Unreleased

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
