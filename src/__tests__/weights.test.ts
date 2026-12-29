import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { s } from '../ui/kit';

test('titles, buttons and labels are drawn at 500; help and tips at 400', () => {
  assert.equal(s.title.fontWeight, '500');
  assert.equal(s.btnText.fontWeight, '500');
  assert.equal(s.label.fontWeight, '500');
  assert.equal(s.help.fontWeight, '400');
  assert.equal(s.tipText.fontWeight, '400');
});

test('no screen draws heavier than 500', () => {
  const dir = join(__dirname, '..', 'ui');
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.tsx'))) {
    const src = readFileSync(join(dir, f), 'utf8');
    for (const m of src.matchAll(/fontWeight: '([^']+)'/g))
      assert.ok(['400', '500'].includes(m[1]!), `${f}: fontWeight ${m[1]}`);
  }
});
