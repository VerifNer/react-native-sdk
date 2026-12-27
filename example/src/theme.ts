// Nafa's look (a fictional fintech), and the same colours and fonts handed
// to the VerifNer flow through `appearance`, so it feels like part of the app.
import type { Appearance } from '@verifner/react-native';

export const C = {
  bg: '#0c0d10',
  surface: '#16181d',
  surface2: '#111317',
  border: '#23262e',
  text: '#eceef1',
  mid: '#9aa1ab',
  soft: '#6f7682',
  accent: '#f5a524',
  onAccent: '#15120a',
  ok: '#6fe0a0',
  okBg: '#17301f',
  warn: '#f5a524',
  warnBg: '#33270f',
  bad: '#f26b6b',
  badBg: '#3a1a1c',
  info: '#8fb0ff',
  infoBg: '#1a2340',
  code: '#0a0b0d',
};

/** The families registered with useFonts in App.tsx. */
export const F = {
  regular: 'Inter_400Regular',
  medium: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'SpaceGrotesk_700Bold',
  displayMedium: 'SpaceGrotesk_500Medium',
  mono: 'JetBrainsMono_400Regular',
};

export const flowAppearance: Appearance = {
  colors: {
    accent: C.accent,
    onAccent: C.onAccent,
    background: C.bg,
    surface: C.surface,
    border: C.border,
    text: C.text,
    textSecondary: C.mid,
    textMuted: C.soft,
  },
  fonts: {
    regular: F.regular,
    medium: F.medium,
    bold: F.bold,
    heading: F.display,
  },
};
