const edits = require('../edits');

const opts = (props) => edits.readOptions(props);

describe('Expo plugin: options', () => {
  it('defaults to the camera alone', () => {
    expect(opts(undefined)).toEqual({
      cameraText: undefined,
      nfc: false,
      nfcText: undefined,
    });
    expect(opts({ nfc: true }).nfc).toBe(true);
    expect(opts({ nfc: { usageDescription: 'Lire la puce' } })).toEqual({
      cameraText: undefined,
      nfc: true,
      nfcText: 'Lire la puce',
    });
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
    expect(Object.keys(plist)).toEqual(['NSCameraUsageDescription']);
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
