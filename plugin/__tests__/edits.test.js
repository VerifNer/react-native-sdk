const { Buffer } = require('buffer');
const fs = require('fs');
const os = require('os');
const path = require('path');
const edits = require('../edits');

const opts = (props) => edits.readOptions(props);

describe('Expo plugin: options', () => {
  it('defaults to the camera and the font', () => {
    expect(opts(undefined)).toEqual({
      cameraText: undefined,
      nfc: false,
      nfcText: undefined,
      font: true,
    });
    expect(opts({ nfc: true }).nfc).toBe(true);
    expect(opts({ nfc: { usageDescription: 'Lire la puce' } })).toEqual({
      cameraText: undefined,
      nfc: true,
      nfcText: 'Lire la puce',
      font: true,
    });
    expect(opts({ font: false }).font).toBe(false);
  });

  it('refuses what it does not know', () => {
    expect(() => opts({ camera: 'x' })).toThrow(
      'unknown plugin option "camera"'
    );
    expect(() => opts({ cameraPermission: 3 })).toThrow('must be a string');
    expect(() => opts({ nfc: 'yes' })).toThrow('nfc must be');
    expect(() => opts({ nfc: { text: 'x' } })).toThrow(
      'unknown nfc option "text"'
    );
    expect(() => opts([])).toThrow('must be an object');
    expect(() => opts({ font: 'figtree' })).toThrow('font must be');
  });
});

describe('Expo plugin: iOS', () => {
  it('adds the camera text, keeping one the app already has', () => {
    expect(edits.editInfoPlist({}, opts()).NSCameraUsageDescription).toBe(
      edits.DEFAULT_CAMERA_TEXT
    );
    expect(
      edits.editInfoPlist({ NSCameraUsageDescription: 'Mine' }, opts())
        .NSCameraUsageDescription
    ).toBe('Mine');
    expect(
      edits.editInfoPlist(
        { NSCameraUsageDescription: 'Mine' },
        opts({ cameraPermission: 'Given' })
      ).NSCameraUsageDescription
    ).toBe('Given');
  });

  it('adds nothing for NFC unless asked', () => {
    const plist = edits.editInfoPlist({}, opts());
    expect(Object.keys(plist)).toEqual([
      'NSCameraUsageDescription',
      'UIAppFonts',
    ]);
    expect(edits.editEntitlements({}, opts())).toEqual({});
    expect(edits.editPodfileProperties({}, opts())).toEqual({});
    expect(edits.editPodfile('platform :ios\n', opts())).toBe(
      'platform :ios\n'
    );
  });

  it('turns the chip reader on, once', () => {
    const o = opts({ nfc: true });
    const plist = edits.editInfoPlist(
      {
        'com.apple.developer.nfc.readersession.iso7816.select-identifiers': [
          'A00000000000',
        ],
      },
      o
    );
    expect(plist.NFCReaderUsageDescription).toBe(edits.DEFAULT_NFC_TEXT);
    expect(
      plist['com.apple.developer.nfc.readersession.iso7816.select-identifiers']
    ).toEqual(['A00000000000', edits.ICAO_AID]);
    edits.editInfoPlist(plist, o);
    expect(
      plist['com.apple.developer.nfc.readersession.iso7816.select-identifiers']
    ).toHaveLength(2);

    const ent = edits.editEntitlements({}, o);
    edits.editEntitlements(ent, o);
    expect(ent['com.apple.developer.nfc.readersession.formats']).toEqual([
      'TAG',
    ]);

    const once = edits.editPodfile("require 'json'\n", o);
    expect(once).toMatch(
      /^# @verifner.*\n\$VerifNerNfcEnabled = true\n\nrequire 'json'\n$/
    );
    expect(edits.editPodfile(once, o)).toBe(once);
  });

  it('raises the deployment target to 15.1, never lowers it', () => {
    const o = opts({ nfc: true });
    expect(edits.editPodfileProperties({}, o)['ios.deploymentTarget']).toBe(
      '15.1'
    );
    expect(
      edits.editPodfileProperties({ 'ios.deploymentTarget': '13.4' }, o)[
        'ios.deploymentTarget'
      ]
    ).toBe('15.1');
    expect(
      edits.editPodfileProperties({ 'ios.deploymentTarget': '16' }, o)[
        'ios.deploymentTarget'
      ]
    ).toBe('16');
  });
});

describe('Expo plugin: the font', () => {
  it("lists Figtree in UIAppFonts once, after the app's own, unless turned off", () => {
    const plist = edits.editInfoPlist({ UIAppFonts: ['Mine.ttf'] }, opts());
    edits.editInfoPlist(plist, opts());
    expect(plist.UIAppFonts).toEqual([
      'Mine.ttf',
      'Figtree-Regular.ttf',
      'Figtree-Medium.ttf',
    ]);
    expect(
      edits.editInfoPlist({}, opts({ font: false })).UIAppFonts
    ).toBeUndefined();
  });

  it('ships the files it embeds, named after their PostScript names', () => {
    expect(edits.FONT_FILES).toEqual([
      'Figtree-Regular.ttf',
      'Figtree-Medium.ttf',
    ]);
    for (const f of [...edits.FONT_FILES, 'OFL.txt'])
      expect(fs.existsSync(path.join(edits.FONT_SOURCE, f))).toBe(true);
    // The name table (UTF-16BE) carries the PostScript name iOS looks up.
    for (const f of edits.FONT_FILES) {
      const ps = Buffer.from(f.replace('.ttf', ''), 'utf16le').swap16();
      expect(
        fs.readFileSync(path.join(edits.FONT_SOURCE, f)).includes(ps)
      ).toBe(true);
    }
    expect(edits.ANDROID_FONT_DIR).toBe(
      path.join('app', 'src', 'main', 'assets', 'fonts')
    );
  });

  it('copies the files, creating the folder, and leaves identical ones alone', () => {
    const dir = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'vn-fonts-')),
      'assets',
      'fonts'
    );
    const written = edits.copyFonts(dir);
    expect(written.map((p) => path.basename(p))).toEqual(edits.FONT_FILES);
    for (const p of written)
      expect(
        fs
          .readFileSync(p)
          .equals(
            fs.readFileSync(path.join(edits.FONT_SOURCE, path.basename(p)))
          )
      ).toBe(true);
    const before = fs.statSync(written[0]).mtimeMs;
    fs.writeFileSync(written[1], 'old');
    edits.copyFonts(dir);
    expect(fs.statSync(written[0]).mtimeMs).toBe(before);
    expect(fs.readFileSync(written[1]).length).toBeGreaterThan(1000);
    fs.rmSync(path.dirname(path.dirname(dir)), { recursive: true });
  });
});

describe('Expo plugin: Android', () => {
  it('sets the NFC switch and merges the packaging rule', () => {
    const o = opts({ nfc: true });
    const items = [
      { type: 'comment', value: 'x' },
      { type: 'property', key: 'verifnerNfcEnabled', value: 'false' },
      {
        type: 'property',
        key: 'android.packagingOptions.excludes',
        value: 'META-INF/a, META-INF/b',
      },
    ];
    edits.editGradleProperties(items, o);
    edits.editGradleProperties(items, o);
    expect(items).toEqual([
      { type: 'comment', value: 'x' },
      { type: 'property', key: 'verifnerNfcEnabled', value: 'true' },
      {
        type: 'property',
        key: 'android.packagingOptions.excludes',
        value: `META-INF/a,META-INF/b,${edits.NFC_PACKAGING_EXCLUDE}`,
      },
    ]);
    const fresh = edits.editGradleProperties([], o);
    expect(fresh).toEqual([
      { type: 'property', key: 'verifnerNfcEnabled', value: 'true' },
      {
        type: 'property',
        key: 'android.packagingOptions.excludes',
        value: edits.NFC_PACKAGING_EXCLUDE,
      },
    ]);
    expect(edits.editGradleProperties([], opts())).toEqual([]);
  });
});
