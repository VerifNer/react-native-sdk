import assert from 'node:assert/strict';
import {
  embeddedFonts,
  FIGTREE,
  fontFor,
  luminance,
  palette,
  resolveFonts,
  textOn,
} from '../core/theme';

test('luminance spans black to white', () => {
  assert.equal(luminance('#000000'), 0);
  assert.ok(Math.abs(luminance('#ffffff') - 1) < 1e-9);
});

test('text on a colour is whichever of white and ink contrasts more', () => {
  // Dark accents keep white, VerifNer's blue included.
  for (const c of ['#2e5bff', '#2563eb', '#7c3aed', '#e11d48', '#000000'])
    assert.equal(textOn(c), '#ffffff', c);
  // Mid tones the 0.55 cut-off gave white at about 2:1 now get ink.
  for (const c of [
    '#f59e0b',
    '#f97316',
    '#16a34a',
    '#06b6d4',
    '#84cc16',
    '#ffffff',
  ])
    assert.equal(textOn(c), '#0b0c0e', c);
});

test('an orange accent gets ink, from the console or the app', () => {
  assert.equal(palette('light', false, { color: '#f97316' }).onAcc, '#0b0c0e');
  assert.equal(
    palette('light', false, null, { colors: { accent: '#f97316' } }).onAcc,
    '#0b0c0e'
  );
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
  const deep = palette('light', false, {
    color: '#123456',
    radius: 'pill',
    title_color: true,
  });
  assert.equal(deep.onAcc, '#ffffff');
  assert.equal(deep.radius, 999);
  assert.equal(deep.titleColor, '#123456');
  assert.equal(palette('light', false, { color: 'red' }).acc, '#2e5bff');
});

test("the app's colours apply over VerifNer's and the console's, per theme", () => {
  const a = {
    colors: { accent: '#f5a524', background: '#0c0d10', text: '#eceef1' },
    darkColors: { accent: '#ffb84d' },
  };
  const light = palette('light', false, { color: '#123456' }, a);
  assert.equal(light.acc, '#f5a524', 'the app wins over the console colour');
  assert.equal(
    light.onAcc,
    '#0b0c0e',
    'the same contrast rule as the console branding'
  );
  assert.equal(
    palette('light', false, null, {
      colors: { accent: '#f5a524', onAccent: '#15120a' },
    }).onAcc,
    '#15120a',
    'or the app says'
  );
  assert.equal(light.bg, '#0c0d10');
  assert.equal(light.text, '#eceef1');
  assert.equal(light.titleColor, '#eceef1');
  assert.equal(light.surface, '#f5f5f7', 'one left out keeps the default');
  const dark = palette('dark', false, null, a);
  assert.equal(dark.acc, '#ffb84d', 'darkColors in the dark theme');
  assert.equal(dark.bg, '#0b0c0e', 'darkColors replace colors, not merge');
  assert.equal(
    palette('dark', false, null, { colors: { accent: '#00aa55' } }).acc,
    '#00aa55',
    'colors serve both without darkColors'
  );
  assert.equal(
    palette('light', false, null, { colors: { accent: 'teal' } }).acc,
    '#2e5bff',
    'not a hex: ignored'
  );
});

test('a font per weight, the weight dropped; regular keeps the weight', () => {
  const fonts = {
    regular: 'Inter',
    medium: 'Inter-SemiBold',
    bold: 'Grotesk-Bold',
    heading: 'Grotesk-Bold',
  };
  assert.deepEqual(fontFor(fonts, '700', false), {
    fontFamily: 'Grotesk-Bold',
    fontWeight: 'normal',
  });
  assert.deepEqual(fontFor(fonts, 'bold', false), {
    fontFamily: 'Grotesk-Bold',
    fontWeight: 'normal',
  });
  assert.deepEqual(fontFor(fonts, '600', false), {
    fontFamily: 'Inter-SemiBold',
    fontWeight: 'normal',
  });
  assert.deepEqual(fontFor(fonts, undefined, false), { fontFamily: 'Inter' });
  assert.deepEqual(fontFor(fonts, '400', true), {
    fontFamily: 'Grotesk-Bold',
    fontWeight: 'normal',
  });
  assert.deepEqual(fontFor({ regular: 'Inter' }, '700', false), {
    fontFamily: 'Inter',
  });
  assert.equal(fontFor(undefined, '700', false), null);
  assert.equal(fontFor({ bold: 'X' }, '400', false), null);
});

const BUILT_IN = ['Figtree-Regular', 'Figtree-Medium', 'Inter'];

test('without fonts from the app, the flow uses Figtree when the app has it built in', () => {
  assert.deepEqual(resolveFonts(undefined, undefined, BUILT_IN), {
    regular: 'Figtree-Regular',
    medium: 'Figtree-Medium',
    bold: 'Figtree-Medium',
  });
  assert.deepEqual(resolveFonts({}, undefined, BUILT_IN), FIGTREE);
  // Never a family the app does not have: the system font instead.
  assert.equal(resolveFonts(undefined, undefined, []), undefined);
  assert.equal(
    resolveFonts(undefined, undefined, ['Figtree-Regular']),
    undefined
  );
});

test("the app's fonts win, exactly as given; 'figtree' asks for it", () => {
  assert.deepEqual(resolveFonts(undefined, 'Inter', BUILT_IN), {
    regular: 'Inter',
  });
  assert.deepEqual(
    resolveFonts({ medium: 'Inter-Medium' }, 'Inter', BUILT_IN),
    { medium: 'Inter-Medium', regular: 'Inter' }
  );
  assert.deepEqual(resolveFonts({ regular: 'Grotesk' }, 'Inter', BUILT_IN), {
    regular: 'Grotesk',
  });
  assert.deepEqual(resolveFonts('figtree', undefined, []), FIGTREE);
  assert.deepEqual(resolveFonts('figtree', 'Inter', []), FIGTREE);
});

test('the fonts built in are read from Expo, and nothing without it', () => {
  const expo = (loader: unknown) => ({
    expo: { modules: { ExpoFontLoader: loader } },
  });
  assert.deepEqual(
    embeddedFonts(expo({ getLoadedFonts: () => ['Figtree-Regular', 3] })),
    ['Figtree-Regular']
  );
  // expo-font 12 (SDK 51) had a property instead.
  assert.deepEqual(
    embeddedFonts(expo({ customNativeFonts: ['Figtree-Medium'] })),
    ['Figtree-Medium']
  );
  assert.deepEqual(embeddedFonts({}), []);
  assert.deepEqual(embeddedFonts(undefined), []);
  assert.deepEqual(embeddedFonts(expo({ getLoadedFonts: () => null })), []);
  assert.deepEqual(
    embeddedFonts(
      expo({
        getLoadedFonts: () => {
          throw new Error('gone');
        },
      })
    ),
    []
  );
  assert.deepEqual(embeddedFonts(), [], 'no Expo under Jest');
});

test('Figtree: titles and buttons (500) take Medium, the rest Regular', () => {
  assert.deepEqual(fontFor(FIGTREE, '500', true), {
    fontFamily: 'Figtree-Medium',
    fontWeight: 'normal',
  });
  assert.deepEqual(fontFor(FIGTREE, '400', false), {
    fontFamily: 'Figtree-Regular',
  });
  assert.deepEqual(fontFor(FIGTREE, undefined, false), {
    fontFamily: 'Figtree-Regular',
  });
});
