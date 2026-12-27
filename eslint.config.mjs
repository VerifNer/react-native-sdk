import { fixupConfigRules } from '@eslint/compat';
import { FlatCompat } from '@eslint/eslintrc';
import js from '@eslint/js';
import prettier from 'eslint-plugin-prettier';
import { defineConfig } from 'eslint/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

export default defineConfig([
  {
    extends: fixupConfigRules(compat.extends('@react-native', 'prettier')),
    plugins: { prettier },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'prettier/prettier': 'error',
      // Fire-and-forget promises are marked with `void`: that is the point.
      'no-void': 'off',
      // The colours, radius and fonts come from the theme at render time (the
      // app's appearance, the console's branding, light or dark), so those
      // styles are built inline; what does not depend on them is in
      // StyleSheet.create.
      'react-native/no-inline-styles': 'off',
    },
  },
  {
    ignores: [
      'node_modules/',
      'lib/',
      'coverage/',
      'example/node_modules/',
      'example/.expo/',
      'example/android/',
      'example/ios/',
    ],
  },
]);
