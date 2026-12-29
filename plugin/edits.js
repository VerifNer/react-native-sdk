// The changes the Expo config plugin makes, as plain functions on plain
// objects, so they can be tested without Expo. `withVerifNer.js` applies them
// through Expo's mods.
const fs = require('fs');
const path = require('path');

/** Shown by iOS when the flow first opens the camera. */
const DEFAULT_CAMERA_TEXT =
  "La caméra photographie votre pièce d'identité et votre visage pour vérifier votre identité.";
/** Shown by iOS when the flow first reads a chip. */
const DEFAULT_NFC_TEXT =
  'Lire la puce de votre document pour vérifier votre identité.';
/** The ICAO application of a passport or ID card chip (eMRTD LDS1). */
const ICAO_AID = 'A0000002471001';
/** CoreNFC reads passports from iOS 15. */
const NFC_IOS_MIN = '15.1';
/** JMRTD brings two BouncyCastle jars that carry this same file. */
const NFC_PACKAGING_EXCLUDE = 'META-INF/versions/9/OSGI-INF/MANIFEST.MF';
const PODFILE_FLAG = '$VerifNerNfcEnabled = true';
/**
 * VerifNer's font, shipped in the package with its licence. Each file is
 * named after its PostScript name, so `fontFamily: 'Figtree-Regular'` finds
 * it on iOS (PostScript name) and on Android (`assets/fonts/<name>.ttf`).
 */
const FONT_FILES = ['Figtree-Regular.ttf', 'Figtree-Medium.ttf'];
const FONT_SOURCE = path.join(__dirname, '..', 'assets', 'fonts');
/** Where Android looks for `fontFamily: '<name>'`, under `android/`. */
const ANDROID_FONT_DIR = path.join('app', 'src', 'main', 'assets', 'fonts');

/** The plugin's options, checked; anything else is refused. */
function readOptions(props) {
  const o = props ?? {};
  if (typeof o !== 'object' || Array.isArray(o)) {
    throw new Error(
      '@verifner/react-native: the plugin options must be an object'
    );
  }
  for (const k of Object.keys(o)) {
    if (k !== 'cameraPermission' && k !== 'nfc' && k !== 'font') {
      throw new Error(`@verifner/react-native: unknown plugin option "${k}"`);
    }
  }
  if (
    o.cameraPermission !== undefined &&
    typeof o.cameraPermission !== 'string'
  ) {
    throw new Error(
      '@verifner/react-native: cameraPermission must be a string'
    );
  }
  if (o.font !== undefined && typeof o.font !== 'boolean') {
    throw new Error('@verifner/react-native: font must be true or false');
  }
  const nfc = o.nfc ?? false;
  if (typeof nfc !== 'boolean') {
    if (typeof nfc !== 'object' || Array.isArray(nfc)) {
      throw new Error(
        '@verifner/react-native: nfc must be true, false or { usageDescription }'
      );
    }
    for (const k of Object.keys(nfc)) {
      if (k !== 'usageDescription') {
        throw new Error(`@verifner/react-native: unknown nfc option "${k}"`);
      }
    }
  }
  return {
    cameraText: o.cameraPermission,
    nfc: nfc !== false,
    nfcText: typeof nfc === 'object' ? nfc.usageDescription : undefined,
    font: o.font !== false,
  };
}

/** A text given in the options wins; otherwise one already there stays. */
function setText(plist, key, given, fallback) {
  if (given !== undefined) plist[key] = given;
  else if (typeof plist[key] !== 'string' || plist[key] === '')
    plist[key] = fallback;
}

function addToArray(dict, key, value) {
  const list = Array.isArray(dict[key]) ? dict[key] : [];
  if (!list.includes(value)) list.push(value);
  dict[key] = list;
}

function editInfoPlist(plist, opts) {
  setText(
    plist,
    'NSCameraUsageDescription',
    opts.cameraText,
    DEFAULT_CAMERA_TEXT
  );
  if (opts.nfc) {
    setText(plist, 'NFCReaderUsageDescription', opts.nfcText, DEFAULT_NFC_TEXT);
    addToArray(
      plist,
      'com.apple.developer.nfc.readersession.iso7816.select-identifiers',
      ICAO_AID
    );
  }
  // Files at the root of the app bundle, where the Xcode project copies them.
  if (opts.font) for (const f of FONT_FILES) addToArray(plist, 'UIAppFonts', f);
  return plist;
}

/**
 * Copies the font files into `dir`, creating it; a file already there with
 * the same bytes is left alone. Returns the paths written to.
 */
function copyFonts(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return FONT_FILES.map((f) => {
    const from = path.join(FONT_SOURCE, f);
    const to = path.join(dir, f);
    const bytes = fs.readFileSync(from);
    if (!fs.existsSync(to) || !fs.readFileSync(to).equals(bytes))
      fs.writeFileSync(to, bytes);
    return to;
  });
}

function editEntitlements(ent, opts) {
  if (opts.nfc)
    addToArray(ent, 'com.apple.developer.nfc.readersession.formats', 'TAG');
  return ent;
}

/** `ios.deploymentTarget` in Podfile.properties.json, raised to 15.1 for the chip reader. */
function editPodfileProperties(props, opts) {
  if (!opts.nfc) return props;
  const current = props['ios.deploymentTarget'];
  if (!current || compareVersions(current, NFC_IOS_MIN) < 0) {
    props['ios.deploymentTarget'] = NFC_IOS_MIN;
  }
  return props;
}

function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** The podspec compiles the chip reader when this global is set before the pods are read. */
function editPodfile(contents, opts) {
  const has = contents.split('\n').some((l) => l.trim() === PODFILE_FLAG);
  if (!opts.nfc || has) return contents;
  return `# @verifner/react-native: compile the NFC chip reader.\n${PODFILE_FLAG}\n\n${contents}`;
}

/**
 * gradle.properties as Expo hands it: a list of `{ type: 'property', key,
 * value }` and `{ type: 'comment', value }` items.
 */
function editGradleProperties(items, opts) {
  if (!opts.nfc) return items;
  setProperty(items, 'verifnerNfcEnabled', 'true');
  const excludes = items.find(
    (i) =>
      i.type === 'property' && i.key === 'android.packagingOptions.excludes'
  );
  if (!excludes) {
    items.push({
      type: 'property',
      key: 'android.packagingOptions.excludes',
      value: NFC_PACKAGING_EXCLUDE,
    });
  } else {
    const parts = excludes.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.includes(NFC_PACKAGING_EXCLUDE))
      parts.push(NFC_PACKAGING_EXCLUDE);
    excludes.value = parts.join(',');
  }
  return items;
}

function setProperty(items, key, value) {
  const found = items.find((i) => i.type === 'property' && i.key === key);
  if (found) found.value = value;
  else items.push({ type: 'property', key, value });
}

module.exports = {
  DEFAULT_CAMERA_TEXT,
  DEFAULT_NFC_TEXT,
  ICAO_AID,
  NFC_PACKAGING_EXCLUDE,
  FONT_FILES,
  FONT_SOURCE,
  ANDROID_FONT_DIR,
  copyFonts,
  readOptions,
  editInfoPlist,
  editEntitlements,
  editPodfileProperties,
  editPodfile,
  editGradleProperties,
};
