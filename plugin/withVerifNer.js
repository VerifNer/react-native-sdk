// The Expo config plugin: `"plugins": ["@verifner/react-native"]` in app.json.
// It writes what docs/integration.md and docs/nfc.md ask a bare app to write
// by hand: the camera permission, and with `nfc: true` the chip reader's
// build switches, capability and texts. The edits themselves are in edits.js.
const fs = require('fs');
const path = require('path');

// The app's own Expo. A package linked from a folder (the example app,
// `npm link`) resolves from its real path, outside the app: then look from
// the project being built.
function configPlugins() {
  try {
    return require('expo/config-plugins');
  } catch {
    return require(
      require.resolve('expo/config-plugins', { paths: [process.cwd()] })
    );
  }
}
const {
  AndroidConfig,
  createRunOncePlugin,
  withDangerousMod,
  withEntitlementsPlist,
  withGradleProperties,
  withInfoPlist,
  withPodfileProperties,
} = configPlugins();
const edits = require('./edits');
const pkg = require('../package.json');

const withVerifNer = (config, props) => {
  const opts = edits.readOptions(props);

  config = withInfoPlist(config, (c) => {
    edits.editInfoPlist(c.modResults, opts);
    return c;
  });
  config = AndroidConfig.Permissions.withPermissions(config, [
    'android.permission.CAMERA',
  ]);

  if (opts.nfc) {
    config = withEntitlementsPlist(config, (c) => {
      edits.editEntitlements(c.modResults, opts);
      return c;
    });
    config = withPodfileProperties(config, (c) => {
      edits.editPodfileProperties(c.modResults, opts);
      return c;
    });
    config = withDangerousMod(config, [
      'ios',
      async (c) => {
        const file = path.join(c.modRequest.platformProjectRoot, 'Podfile');
        const before = fs.readFileSync(file, 'utf8');
        const after = edits.editPodfile(before, opts);
        if (after !== before) fs.writeFileSync(file, after);
        return c;
      },
    ]);
    config = withGradleProperties(config, (c) => {
      edits.editGradleProperties(c.modResults, opts);
      return c;
    });
  }
  return config;
};

module.exports = createRunOncePlugin(withVerifNer, pkg.name, pkg.version);
