# NFC chip reading

Reads the chip of a passport, or of an ID card with a chip, and hands back
the raw files for the VerifNer API to authenticate. The paper Nigerien CNI
has no chip. Android and iOS only.

This is the only native code in the package, and it is **off by default**:
an app that does not turn it on compiles a stub, gets no extra dependency or
permission, and `nfcAvailability()` answers `'unavailable'`.

Status:

- **Android: works on a physical phone.** From a React Native 0.81 app with
  the reader turned on, a passport (opened with BAC) and an ID card with a
  chip (opened with PACE) were each read in full: EF.SOD, EF.DG1 and EF.DG2.
  The guided flow with the chip step (`<VerifNerFlow nfc>`) ran end to end
  with an ID card: photos, key read by the API, chip, selfie, verdict.
- **iOS: builds, not yet run on an iPhone.**

## Turning it on

**Android** (`minSdk 24`)

1. In `android/gradle.properties`:

   ```properties
   verifnerNfcEnabled=true
   ```

2. JMRTD brings two BouncyCastle jars that carry the same metadata file. In
   `android/app/build.gradle`:

   ```groovy
   android {
       packaging {
           resources.excludes += "META-INF/versions/9/OSGI-INF/MANIFEST.MF"
       }
   }
   ```

The `NFC` permission then comes with the package's manifest, declared as not
required so the app still installs on phones without NFC.

**iOS** (iOS 15.1, iPhone 7 or later; no iPad)

1. At the top of the `Podfile`, then `pod install`:

   ```ruby
   $VerifNerNfcEnabled = true
   ```

2. Capability "Near Field Communication Tag Reading" (entitlement
   `com.apple.developer.nfc.readersession.formats` = `TAG`). It needs a paid
   Apple Developer team.
3. `Info.plist`:

   ```xml
   <key>NFCReaderUsageDescription</key>
   <string>Lire la puce de votre document pour vérifier votre identité.</string>
   <key>com.apple.developer.nfc.readersession.iso7816.select-identifiers</key>
   <array><string>A0000002471001</string></array>
   ```

## In the guided flow

```tsx
<VerifNerFlow sessionId={…} clientToken={…} apiUrl={…} camera={visionCamera} nfc />
```

With `nfc`, and when the phone can read a chip right now, the flow adds one
step after the document photos (never for the paper CNI):

1. It asks the API for the chip key, read from the photo that shows the MRZ
   (`POST /v1/sessions/{id}/mrz`: the passport page, or the back of a card).
2. The person holds the phone on the document while the chip is read, with a
   progress bar.
3. The flow goes on to the selfie and sends photos and chip together.

If the API cannot read the key, or the chip refuses it, a three-field form
asks the person for it. « Continuer sans la puce » is always there: the step
is never a dead end. Without the native reader, on a phone without NFC, or
with NFC off, the step does not show and the flow is the usual one.

## Headless use

```ts
import {
  cancelChipRead,
  ChipReadError,
  createClient,
  mrzKeyFromMrz,
  nfcAvailability,
  readChip,
} from '@verifner/react-native';

if ((await nfcAvailability()) === 'ready') {
  try {
    const key = (await vn.mrzKey(backOrPassportPhoto)) ?? mrzKeyFromMrz(mrzLines);
    const chip = await readChip(key, {
      onProgress: ({ step, fraction }) => setProgress({ step, fraction }),
    });
    const out = await vn.verify({ front, back, selfie, chip });
  } catch (e) {
    if (e instanceof ChipReadError) e.code; // 'tagLost', 'accessDenied', 'cancelled'…
  }
}
```

- `'disabled'` (Android): NFC is off; send the person to the NFC settings.
  `'unavailable'`: verify by photos only.
- Android waits for the document silently: show a "hold the phone on the
  document" screen, and call `cancelChipRead()` to stop. iOS shows its own
  sheet, in French or English from the device language.
- `tagLost` is worth another try (the phone moved); `accessDenied` means the
  key was wrong.
- `readPortrait: false` skips the portrait (15–30 KB, a few seconds). Keep it
  on: the API then compares the selfie with the portrait the state signed.

## The MRZ key

The chip only opens with the document number, date of birth and date of
expiry printed in the MRZ (`MrzKey`, dates as `YYMMDD`). Three ways to get it:

- `client.mrzKey(photo)`: the API reads it from the photo, and answers only
  when every MRZ check digit holds (null otherwise);
- `mrzKeyFromMrz(lines)`, from MRZ lines the app read itself (TD3 2×44, TD1
  3×30, long card numbers handled);
- the three values typed by the person.

## What is sent

The phone decides nothing: `verify({ ..., chip })` adds one text field,
`chip`, to the upload, holding the files in base64 exactly as read
(`{ sod, dg1, dg2 }`). The API checks the hashes, the signature and who
signed. The field has no effect until chip verification is enabled on the API
the app talks to.

## How it is built

| Where | What |
|---|---|
| `src/nfc/` | `mrzKey.ts` (pure), `reader.ts` (the bridge to the native module `VerifNerNfc`). Tests in `src/__tests__/nfc.test.ts`. |
| `src/ui/ChipStep.tsx` | The flow's chip step; `core/flow.ts` places it. |
| `android/` | `VerifNerNfcModule` (reader mode). `src/nfc` holds the reader on JMRTD 0.7.42 + BouncyCastle (PACE when the chip offers it, else BAC); `src/nonfc` the stub. `build.gradle` picks one from `verifnerNfcEnabled`. |
| `ios/` | `VerifNerNfc.m` exports the module; `nfc/` holds the reader on NFCPassportReader 2.x (CoreNFC), `nonfc/` the stub. The podspec picks one from `$VerifNerNfcEnabled`. |

Licences of what the reader pulls in: JMRTD LGPL-3.0 (linked as a library;
list it in the app's notices), NFCPassportReader MIT, BouncyCastle MIT,
OpenSSL-Universal Apache-2.0.

## Not done

- An Expo config plugin for the setup above.
- Active / Chip Authentication (a cloned chip is not detected).
