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

export const isHex = (c: unknown): c is string =>
  typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

/** `systemDark`: the phone's appearance, used when neither the option nor the branding sets a theme. */
export function palette(
  theme: 'light' | 'dark' | 'auto',
  systemDark: boolean,
  brand: Branding | null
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
    onAcc = luminance(brand.color) > 0.55 ? '#0b0c0e' : '#ffffff';
  }
  return {
    dark,
    ...base,
    acc,
    accTint,
    onAcc,
    radius: brand?.radius ? RADII[brand.radius] : 12,
    titleColor: brand?.title_color ? acc : base.text,
  };
}
