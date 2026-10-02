# Changelog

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
