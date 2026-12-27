import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { version } from '../version';

test('the version export matches package.json', () => {
  const pkg = JSON.parse(
    readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')
  ) as { version: string };
  assert.equal(version, pkg.version);
});

test('the public API is the documented surface, nothing internal', () => {
  // Read the entry file: importing it would load React Native.
  const src = readFileSync(join(__dirname, '..', 'index.ts'), 'utf8');
  const values = [...src.matchAll(/^\s+([A-Za-z]\w*),?$/gm)]
    .map((m) => m[1])
    .concat([...src.matchAll(/export \{ (\w+)[ ,]/g)].map((m) => m[1]));
  for (const internal of [
    'assess',
    'GUIDES',
    'prepareUpload',
    'loadFaceFinder',
    'Burst',
    't',
    'COUNTRY_CODES',
    'DEFAULT_FACE_MODEL_URL',
  ])
    assert.ok(!values.includes(internal), `${internal} is exported`);
  for (const pub of [
    'VerifNerFlow',
    'createClient',
    'VerifNerApiError',
    'readChip',
    'version',
  ])
    assert.ok(values.includes(pub), `${pub} is not exported`);
});
