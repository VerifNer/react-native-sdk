// Draws the web SDK's inline SVG strings with react-native-svg. The strings
// use CSS variables for the theme; they are resolved here, once per palette.
import { memo, useMemo } from 'react';
import { SvgXml } from 'react-native-svg';
import type { Palette } from '../core/theme';

export function resolveColors(xml: string, p: Palette): string {
  return xml
    .replace(/var\(--vn-illo-1\)/g, p.illo1)
    .replace(/var\(--vn-illo-2\)/g, p.illo2)
    .replace(/var\(--vn-illo-3\)/g, p.illo3)
    .replace(/var\(--vn-acc\)/g, p.acc);
}

interface Props {
  xml: string;
  palette: Palette;
  /** `currentColor` in the markup. */
  color?: string;
  width: number;
  height?: number;
}

export const Svg = memo(function SvgImpl({
  xml,
  palette,
  color,
  width,
  height,
}: Props) {
  const resolved = useMemo(() => resolveColors(xml, palette), [xml, palette]);
  return (
    <SvgXml
      xml={resolved}
      color={color ?? palette.text}
      width={width}
      height={height ?? width}
    />
  );
});
