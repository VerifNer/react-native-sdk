# NFC chip reading

Reads the chip of a passport, or of an ID card with a chip, and hands back
the raw files for the VerifNer API to authenticate. The paper Nigerien CNI
has no chip. Android and iOS only.

This is the only native code in the package, and it is **off by default**:
an app that does not turn it on compiles a stub, gets no extra dependency or
permission, and `nfcAvailability()` answers `'unavailable'`.

Status: the bridge compiles on both platforms. The Android reader it wraps
(JMRTD) has read real passports and ID cards in another VerifNer SDK that
shares the same code, with both access protocols (BAC and PACE). This
package's own bridge has not yet been run on a device, and nothing has been
run on an iPhone.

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

## Usage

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
    const chip = await readChip(mrzKeyFromMrz(mrzLines), {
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
expiry printed in the MRZ (`MrzKey`, dates as `YYMMDD`). The SDK does not read
the MRZ on the device (the API does), so the app needs one of:

- text recognition of the MRZ on the document photo, then
  `mrzKeyFromMrz(lines)` (TD3 2×44, TD1 3×30, long card numbers handled);
- a small form for the three values.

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
| `android/` | `VerifNerNfcModule` (reader mode). `src/nfc` holds the reader on JMRTD 0.7.42 + BouncyCastle (PACE when the chip offers it, else BAC); `src/nonfc` the stub. `build.gradle` picks one from `verifnerNfcEnabled`. |
| `ios/` | `VerifNerNfc.m` exports the module; `nfc/` holds the reader on NFCPassportReader 2.x (CoreNFC), `nonfc/` the stub. The podspec picks one from `$VerifNerNfcEnabled`. |

Licences of what the reader pulls in: JMRTD LGPL-3.0 (linked as a library;
list it in the app's notices), NFCPassportReader MIT, BouncyCastle MIT,
OpenSSL-Universal Apache-2.0.

## Not done

- A step in `<VerifNerFlow>`: where the chip reading goes, its texts, and
  where the MRZ key comes from.
- An Expo config plugin for the setup above.
- Active / Chip Authentication (a cloned chip is not detected).
