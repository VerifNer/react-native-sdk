// Colours of the flow: the tokens of @verifner/web (light and
// dark), with an Entreprise branding laid on top.
import type { Branding } from '../api/types';

export interface Palette {
  dark: boolean;
  bg: string;
  surface: string;
  border: string;
  text: string;
  mid: string;
  soft: string;
  acc: string;
  accTint: string;
  onAcc: string;
  ok: string;
  okDot: string;
  okTint: string;
  warn: string;
  warnTint: string;
  bad: string;
  badTint: string;
  illo1: string;
  illo2: string;
  illo3: string;
  /** Button corner radius. */
  radius: number;
  titleColor: string;
}

const LIGHT = {
  bg: '#ffffff',
  surface: '#f5f5f7',
  border: '#e3e3e5',
  text: '#1d1d1f',
  mid: '#5f6168',
  soft: '#8b8e94',
  acc: '#2e5bff',
  accTint: '#e9effd',
  ok: '#3b7e52',
  okDot: '#22a052',
  okTint: '#e2f5e3',
  warn: '#c25a1f',
  warnTint: '#fbe7d8',
  bad: '#d93f37',
  badTint: '#f8d9d9',
  illo1: '#ffffff',
  illo2: '#dfe3ea',
  illo3: '#b9c1ce',
};

const DARK = {
  bg: '#0b0c0e',
  surface: '#16181d',
  border: '#262930',
  text: '#eceef1',
  mid: '#a4a9b3',
  soft: '#7c828d',
  acc: '#4d74ff',
  accTint: 'rgba(77,116,255,0.16)',
  ok: '#4cc382',
  okDot: '#2fbf7a',
  okTint: 'rgba(47,191,122,0.16)',
  warn: '#f09a5f',
  warnTint: 'rgba(238,123,61,0.18)',
  bad: '#f26b6b',
  badTint: 'rgba(242,107,107,0.2)',
  illo1: '#1d2026',
  illo2: '#2e323a',
  illo3: '#4a505b',
};

const RADII = { pill: 999, soft: 10, square: 4 } as const;

/** Relative luminance of a #RRGGBB colour, to pick readable text on it. */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const INK = '#0b0c0e';

/**
 * The text colour for a #RRGGBB background: white or near-black, whichever
 * contrasts more (WCAG ratio). A fixed luminance cut-off of 0.55 put white
 * on orange, green or sky blue at about 2:1; this keeps white only where it
 * reads, from about 4.6:1 (luminance below about 0.19).
 */
export function textOn(hex: string): string {
  const l = luminance(hex);
  const white = 1.05 / (l + 0.05);
  const ink = (l + 0.05) / (luminance(INK) + 0.05);
  return white >= ink ? '#ffffff' : INK;
}

export const isHex = (c: unknown): c is string =>
  typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

/** Colours an app may set, #RRGGBB; one left out keeps VerifNer's. */
export interface AppearanceColors {
  /** Buttons, progress, selection, the camera guides. */
  accent?: string;
  /** Text and icons on the accent; by default white or near-black from the accent's lightness. */
  onAccent?: string;
  background?: string;
  /** Cards, tips, fields. */
  surface?: string;
  border?: string;
  text?: string;
  /** Help text under titles. */
  textSecondary?: string;
  /** Hints, captions. */
  textMuted?: string;
}

/**
 * Fonts registered in the app. On Android each weight of a custom font is a
 * family of its own (`Inter-Medium`), so give one per weight; with only
 * `regular`, the other weights ask the system to embolden it. The flow draws
 * two weights: 500 (titles and buttons) and 400 (everything else).
 */
export interface AppearanceFonts {
  regular?: string;
  /** 500 and 600: titles and buttons. */
  medium?: string;
  /** 700 and above. No text of the flow is drawn this heavy. */
  bold?: string;
  /** Screen titles; `medium` (or `regular`) when not set. */
  heading?: string;
}

/** The app's own look for the flow: colours and fonts. Logo, texts and button shape come from the console's branding (Entreprise plan). */
export interface Appearance {
  /** Used in the light theme, and in the dark one when `darkColors` is not set. */
  colors?: AppearanceColors;
  /** Used in the dark theme. */
  darkColors?: AppearanceColors;
  /**
   * The app's fonts by weight, or `'figtree'`: VerifNer's Figtree, which the
   * app embeds itself (the Expo plugin does it, or the files in the
   * package's `assets/fonts`). Without fonts, the flow uses Figtree when the
   * Expo plugin embedded it, else the system font.
   */
  fonts?: AppearanceFonts | 'figtree';
}

/**
 * VerifNer's font, as the Expo plugin embeds it. The file names are the
 * PostScript names, so the same family names work on iOS (which looks up the
 * PostScript name) and Android (which looks up `assets/fonts/<name>.ttf`).
 */
export const FIGTREE: Readonly<AppearanceFonts> = {
  regular: 'Figtree-Regular',
  medium: 'Figtree-Medium',
  bold: 'Figtree-Medium',
};

/**
 * The fonts built into the app, as Expo lists them: `expo-font`'s native
 * module reads `UIAppFonts` on iOS and `assets/fonts/` on Android, which is
 * where the plugin puts Figtree at prebuild. Read from the global Expo
 * installs (`expo.modules.ExpoFontLoader`, a property Expo keeps for
 * libraries outside Expo), so nothing is imported: a bare React Native app
 * gets an empty list. `getLoadedFonts()` from expo-font 13 (SDK 52),
 * `customNativeFonts` in 12 (SDK 51).
 */
export function embeddedFonts(g: unknown = globalThis): string[] {
  try {
    const loader = (
      g as { expo?: { modules?: { ExpoFontLoader?: FontLoader } } } | undefined
    )?.expo?.modules?.ExpoFontLoader;
    if (!loader) return [];
    const list =
      typeof loader.getLoadedFonts === 'function'
        ? loader.getLoadedFonts()
        : loader.customNativeFonts;
    return Array.isArray(list)
      ? list.filter((n): n is string => typeof n === 'string')
      : [];
  } catch {
    return [];
  }
}

interface FontLoader {
  getLoadedFonts?: () => unknown;
  customNativeFonts?: unknown;
}

/**
 * The fonts the flow draws with: the app's (`appearance.fonts`, then
 * `fontFamily` as the regular one), exactly as given; `'figtree'`; or, when
 * the app gives none, Figtree if the app has it built in. `undefined` is the
 * system font. Never a family the app does not have: iOS reports an unknown
 * one as an error.
 */
export function resolveFonts(
  given: AppearanceFonts | 'figtree' | undefined,
  fontFamily: string | undefined,
  embedded: readonly string[]
): AppearanceFonts | undefined {
  if (given === 'figtree') return { ...FIGTREE };
  const f: AppearanceFonts = { ...given };
  if (fontFamily && !f.regular) f.regular = fontFamily;
  if (Object.keys(f).length) return f;
  return embedded.includes('Figtree-Regular') &&
    embedded.includes('Figtree-Medium')
    ? { ...FIGTREE }
    : undefined;
}

const COLOR_KEYS: Record<keyof AppearanceColors, keyof Palette> = {
  accent: 'acc',
  onAccent: 'onAcc',
  background: 'bg',
  surface: 'surface',
  border: 'border',
  text: 'text',
  textSecondary: 'mid',
  textMuted: 'soft',
};

/** `systemDark`: the phone's appearance, used when neither the option nor the branding sets a theme. */
export function palette(
  theme: 'light' | 'dark' | 'auto',
  systemDark: boolean,
  brand: Branding | null,
  appearance?: Appearance | null
): Palette {
  const dark = brand?.theme
    ? brand.theme === 'dark'
    : theme === 'auto'
      ? systemDark
      : theme === 'dark';
  const base = dark ? DARK : LIGHT;
  let acc = base.acc;
  let accTint = base.accTint;
  let onAcc = '#ffffff';
  if (isHex(brand?.color)) {
    acc = brand.color;
    accTint = brand.color + (dark ? '33' : '1f');
    onAcc = textOn(brand.color);
  }
  const out: Palette = {
    dark,
    ...base,
    acc,
    accTint,
    onAcc,
    radius: brand?.radius ? RADII[brand.radius] : 12,
    titleColor: brand?.title_color ? acc : base.text,
  };
  // The app's own colours, the most specific: over VerifNer's and the console's.
  const mine = dark
    ? (appearance?.darkColors ?? appearance?.colors)
    : appearance?.colors;
  if (mine) {
    for (const [k, slot] of Object.entries(COLOR_KEYS) as [
      keyof AppearanceColors,
      keyof Palette,
    ][]) {
      const c = mine[k];
      if (isHex(c)) (out as unknown as Record<string, unknown>)[slot] = c;
    }
    if (isHex(mine.accent)) {
      out.accTint = mine.accent + (dark ? '33' : '1f');
      if (!isHex(mine.onAccent)) out.onAcc = textOn(mine.accent);
      if (brand?.title_color) out.titleColor = mine.accent;
    }
    if (isHex(mine.text) && !brand?.title_color) out.titleColor = mine.text;
  }
  return out;
}

type Weight = string | number | undefined;

/**
 * The font for a piece of text: the family for its weight when the app gave
 * one (and then the weight itself is dropped, or Android would embolden an
 * already bold face), else `regular` with the weight kept.
 */
export function fontFor(
  fonts: AppearanceFonts | undefined,
  weight: Weight,
  heading: boolean
): { fontFamily: string; fontWeight?: 'normal' } | null {
  if (!fonts) return null;
  if (heading && fonts.heading)
    return { fontFamily: fonts.heading, fontWeight: 'normal' };
  const w = weight === 'bold' ? 700 : Number(weight ?? 400) || 400;
  if (w >= 700 && fonts.bold)
    return { fontFamily: fonts.bold, fontWeight: 'normal' };
  if (w >= 500 && w < 700 && fonts.medium)
    return { fontFamily: fonts.medium, fontWeight: 'normal' };
  return fonts.regular ? { fontFamily: fonts.regular } : null;
}
