// The example runs the SDK from this repository's source, so a change in
// ../src shows on the next reload. In your app, `npm install
// @verifner/react-native` and keep Expo's default Metro config.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const root = path.resolve(__dirname, '..');
const config = getDefaultConfig(__dirname);

config.watchFolders = [root];
// One copy of React, React Native and the SDK's native peers: the example's.
// The repository root has its own (for the SDK's tests); Metro must not see
// them, or the SDK's source would load a second React.
const peers = [
  'react',
  'react-native',
  'react-native-svg',
  'react-native-vision-camera',
  '@react-native-community/image-editor',
];
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
config.resolver.blockList = peers.map(
  (p) => new RegExp(`^${escape(path.join(root, 'node_modules', p))}[\\/].*$`)
);
config.resolver.extraNodeModules = Object.fromEntries(
  peers.map((p) => [p, path.join(__dirname, 'node_modules', p)])
);
config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, 'node_modules'),
  path.resolve(root, 'node_modules'),
];

const sdk = {
  '@verifner/react-native': path.join(root, 'src/index.ts'),
  '@verifner/react-native/vision-camera': path.join(
    root,
    'src/adapters/vision-camera.tsx'
  ),
};
config.resolver.resolveRequest = (context, name, platform) =>
  sdk[name]
    ? { type: 'sourceFile', filePath: sdk[name] }
    : context.resolveRequest(context, name, platform);

module.exports = config;
