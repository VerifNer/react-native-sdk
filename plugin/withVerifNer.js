// The Expo config plugin: `"plugins": ["@verifner/react-native"]` in app.json.
// It writes what docs/integration.md and docs/nfc.md ask a bare app to write
// by hand: the camera permission, VerifNer's font (Figtree, unless
// `font: false`), and with `nfc: true` the chip reader's build switches,
// capability and texts. The edits themselves are in edits.js.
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
  IOSConfig,
  createRunOncePlugin,
  withDangerousMod,
  withEntitlementsPlist,
  withGradleProperties,
  withInfoPlist,
  withPodfileProperties,
  withXcodeProject,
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

  if (opts.font) {
    // iOS: the files in ios/<project>/, copied into the app bundle as
    // resources and listed in UIAppFonts (editInfoPlist), as Expo does for
    // GoogleService-Info.plist.
    config = withDangerousMod(config, [
      'ios',
      async (c) => {
        const name = IOSConfig.XcodeUtils.getProjectName(
          c.modRequest.projectRoot
        );
        edits.copyFonts(path.join(c.modRequest.platformProjectRoot, name));
        return c;
      },
    ]);
    config = withXcodeProject(config, (c) => {
      const name = IOSConfig.XcodeUtils.getProjectName(
        c.modRequest.projectRoot
      );
      for (const f of edits.FONT_FILES) {
        const filepath = `${name}/${f}`;
        if (!c.modResults.hasFile(filepath)) {
          IOSConfig.XcodeUtils.addResourceFileToGroup({
            filepath,
            groupName: name,
            project: c.modResults,
            isBuildFile: true,
            verbose: true,
          });
        }
      }
      return c;
    });
    // Android: React Native finds `fontFamily: 'Figtree-Regular'` in
    // assets/fonts/Figtree-Regular.ttf.
    config = withDangerousMod(config, [
      'android',
      async (c) => {
        edits.copyFonts(
          path.join(c.modRequest.platformProjectRoot, edits.ANDROID_FONT_DIR)
        );
        return c;
      },
    ]);
  }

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
