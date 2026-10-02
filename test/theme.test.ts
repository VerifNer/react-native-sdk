import { test } from 'node:test';
import assert from 'node:assert/strict';
import { luminance, palette } from '../src/core/theme';

test('luminance spans black to white', () => {
  assert.equal(luminance('#000000'), 0);
  assert.ok(Math.abs(luminance('#ffffff') - 1) < 1e-9);
});

test('the theme follows the option, then the phone; a branding wins', () => {
  assert.equal(palette('auto', true, null).dark, true);
  assert.equal(palette('auto', false, null).dark, false);
  assert.equal(palette('light', true, null).dark, false);
  assert.equal(palette('light', false, { theme: 'dark' }).dark, true);
});

test('a brand colour sets the accent and readable text on it', () => {
  const light = palette('light', false, { color: '#ffd400' });
  assert.equal(light.acc, '#ffd400');
  assert.equal(light.onAcc, '#0b0c0e');
  const deep = palette('light', false, { color: '#123456', radius: 'pill', title_color: true });
  assert.equal(deep.onAcc, '#ffffff');
  assert.equal(deep.radius, 999);
  assert.equal(deep.titleColor, '#123456');
  assert.equal(palette('light', false, { color: 'red' }).acc, '#2e5bff');
});
