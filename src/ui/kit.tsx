// The pieces every screen is built from, after the layout of the web SDK:
// a top row (back, or close on the first page; progress; language), a title and one
// sentence of help, the content, and a pinned foot with the action and the
// "Sécurisé par VerifNer" line.
import { createContext, useContext, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { t, type Key, type Lang } from '../i18n';
import { fontFor, type AppearanceFonts, type Palette } from '../core/theme';
import type { Discard } from '../files';
import { I, MARK, WELCOME_ILLUSTRATION } from './icons';
import { Svg } from './Svg';

export interface Ctx {
  palette: Palette;
  lang: Lang;
  /** The app's fonts (`appearance.fonts`, or `fontFamily` as the regular one). */
  fonts?: AppearanceFonts | undefined;
  showSecured: boolean;
  showProgress: boolean;
  /** An Entreprise branding applies: the progress fill takes its colour. */
  branded: boolean;
  /** Deletes a file the flow wrote (a no-op without the app's `removeFile`). */
  discard: Discard;
  /**
   * Leaving the flow from its first page: a page with no back button shows a
   * close button in its place. Set only while the first page shows and the
   * app gives `onExit`.
   */
  exit?: (() => void) | undefined;
}

export const FlowContext = createContext<Ctx | null>(null);

export function useFlow() {
  const c = useContext(FlowContext);
  if (!c) throw new Error('VerifNer UI used outside <VerifNerFlow>');
  return { ...c, T: (k: Key) => t(c.lang, k) };
}

interface TxtProps {
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
  /** With `numberOfLines`: shrink the text slightly rather than cut or wrap it. */
  fit?: boolean;
  accessibilityRole?: 'header' | 'text' | 'link';
  /** Works nested in another Txt, unlike a Pressable: inline links. */
  onPress?: () => void;
}

export function Txt({
  style,
  children,
  numberOfLines,
  fit,
  accessibilityRole,
  onPress,
}: TxtProps) {
  const { palette, fonts } = useFlow();
  const weight = (StyleSheet.flatten(style) as TextStyle | undefined)
    ?.fontWeight;
  return (
    <Text
      style={[
        { color: palette.text },
        style,
        fontFor(fonts, weight, accessibilityRole === 'header'),
      ]}
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={fit}
      minimumFontScale={fit ? 0.85 : undefined}
      accessibilityRole={accessibilityRole}
      onPress={onPress}
    >
      {children}
    </Text>
  );
}

export function IconButton({
  xml,
  label,
  onPress,
  color,
}: {
  xml: string;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  const { palette } = useFlow();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        s.iconBtn,
        pressed && { backgroundColor: palette.surface },
      ]}
    >
      <Svg
        xml={xml}
        palette={palette}
        color={color ?? palette.text}
        width={26}
      />
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  primary = true,
  icon,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  icon?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useFlow();
  const fg = primary ? palette.onAcc : palette.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        {
          borderRadius: palette.radius,
          backgroundColor: primary ? palette.acc : palette.surface,
          opacity: disabled ? 0.5 : 1,
        },
        pressed && { transform: [{ scale: 0.985 }] },
        style,
      ]}
    >
      {icon ? <Svg xml={icon} palette={palette} color={fg} width={21} /> : null}
      <Txt style={[s.btnText, { color: fg }]}>{label}</Txt>
    </Pressable>
  );
}

export function Secured() {
  const { palette, T, showSecured } = useFlow();
  if (!showSecured) return null;
  return (
    <View style={s.secured}>
      {/* One line that may shrink a little: Android can give this label a
          box a pixel too narrow (odd screen densities, a larger system font)
          and would otherwise wrap its last word onto a line that does not show. */}
      <Txt style={[s.small, { color: palette.soft }]} numberOfLines={1} fit>
        {T('secured')}
      </Txt>
      <Svg
        xml={MARK}
        palette={palette}
        color={palette.text}
        width={14}
        height={16}
      />
      <Txt
        style={[s.small, { color: palette.text, fontWeight: '500' }]}
        numberOfLines={1}
        fit
      >
        VerifNer
      </Txt>
    </View>
  );
}

export function Privacy({ training }: { training: boolean }) {
  const { palette, T } = useFlow();
  return (
    <View style={s.privacy}>
      <Svg xml={I.shield} palette={palette} color={palette.ok} width={17} />
      <Txt
        style={[
          s.small,
          { color: palette.mid, textAlign: 'center', flexShrink: 1 },
        ]}
      >
        {T(training ? 'privacyTraining' : 'privacy')}
      </Txt>
    </View>
  );
}

export function Tips({
  items,
  variant = 'tips',
}: {
  items: [string, Key][];
  variant?: 'tips' | 'remind';
}) {
  const { palette, T } = useFlow();
  const remind = variant === 'remind';
  return (
    <View style={s.tips}>
      {items.map(([icon, key]) => (
        <View key={key} style={s.tipRow}>
          <View
            style={[
              remind ? s.checkIcon : s.tipIcon,
              { backgroundColor: palette.surface },
            ]}
          >
            <Svg
              xml={icon}
              palette={palette}
              color={remind ? palette.soft : palette.acc}
              width={remind ? 18 : 21}
            />
          </View>
          <Txt
            style={[
              s.tipText,
              remind && {
                color: palette.mid,
                fontSize: 16.5,
              },
            ]}
          >
            {T(key)}
          </Txt>
        </View>
      ))}
    </View>
  );
}

export function Illustration({ xml }: { xml: string }) {
  const { palette } = useFlow();
  return (
    <View
      style={[
        s.illo,
        {
          backgroundColor: palette.surface,
          borderRadius: palette.radius === 4 ? 4 : 18,
        },
      ]}
    >
      <Svg xml={xml} palette={palette} width={250} height={156} />
    </View>
  );
}

export function Label({ children }: { children: string }) {
  const { palette } = useFlow();
  return (
    <Txt style={[s.label, { color: palette.soft }]}>
      {children.toUpperCase()}
    </Txt>
  );
}

/** The progress bar: the share of the path done. */
function Bar({ share }: { share: number }) {
  const { palette, showProgress, branded } = useFlow();
  return (
    <View
      style={[
        s.bar,
        { backgroundColor: palette.border, opacity: showProgress ? 1 : 0 },
      ]}
    >
      <View
        style={[
          s.barFill,
          {
            width: `${share}%`,
            backgroundColor: branded ? palette.acc : palette.text,
          },
        ]}
      />
    </View>
  );
}

export interface PageProps {
  share: number;
  onBack?: (() => void) | undefined;
  /** Replaces the progress bar (the welcome screen's language switch). */
  end?: ReactNode;
  hideBar?: boolean;
  title?: string;
  help?: string;
  center?: boolean;
  children?: ReactNode;
  foot?: ReactNode;
  /** Keep the content vertically centred (sending, result, errors). */
  middle?: boolean;
  /** The content was scrolled (the country list fetches the flags on screen). */
  onScroll?: ((e: NativeSyntheticEvent<NativeScrollEvent>) => void) | undefined;
}

export function Page({
  share,
  onBack,
  end,
  hideBar,
  title,
  help,
  center,
  children,
  foot,
  middle,
  onScroll,
}: PageProps) {
  const { palette, T, exit } = useFlow();
  return (
    <View style={[s.root, { backgroundColor: palette.bg }]}>
      <View style={s.top}>
        <View style={s.slot}>
          {onBack ? (
            <IconButton xml={I.back} label={T('back')} onPress={onBack} />
          ) : exit ? (
            <IconButton xml={I.close} label={T('close')} onPress={exit} />
          ) : null}
        </View>
        {end !== undefined || hideBar ? (
          <View style={{ flex: 1 }} />
        ) : (
          <Bar share={share} />
        )}
        <View style={[s.slot, s.slotEnd]}>{end}</View>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[s.main, center && s.center, middle && s.middle]}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={onScroll ? 100 : undefined}
      >
        {title ? (
          <Txt
            style={[
              s.title,
              { color: palette.titleColor },
              center && { textAlign: 'center' },
            ]}
            accessibilityRole="header"
          >
            {title}
          </Txt>
        ) : null}
        {help ? (
          <Txt
            style={[
              s.help,
              { color: palette.mid },
              center && { textAlign: 'center' },
            ]}
          >
            {help}
          </Txt>
        ) : null}
        {children}
      </ScrollView>
      <View style={[s.foot, { backgroundColor: palette.bg }]}>
        {foot}
        <Secured />
      </View>
    </View>
  );
}

/** A coloured disc with an icon: the result and error screens. */
export function Disc({
  xml,
  tone,
}: {
  xml: string;
  tone: 'ok' | 'warn' | 'bad';
}) {
  const { palette } = useFlow();
  const bg =
    tone === 'ok'
      ? palette.okTint
      : tone === 'warn'
        ? palette.warnTint
        : palette.badTint;
  const fg =
    tone === 'ok' ? palette.ok : tone === 'warn' ? palette.warn : palette.bad;
  return (
    <View style={[s.disc, { backgroundColor: bg }]}>
      <Svg xml={xml} palette={palette} color={fg} width={34} />
    </View>
  );
}

export function Spinner() {
  const { palette } = useFlow();
  return <ActivityIndicator size="large" color={palette.acc} />;
}

/**
 * What the welcome screen shows at the top: the branding's logo, else its
 * app name's initial, else VerifNer's illustration (the mark stays in the
 * « Sécurisé par VerifNer » line).
 */
export function welcomeTop(
  uri: string | null | undefined,
  name: string | undefined
):
  | { kind: 'logo'; uri: string }
  | { kind: 'initial'; letter: string }
  | { kind: 'illustration' } {
  if (uri) return { kind: 'logo', uri };
  const letter = name?.trim()[0]?.toUpperCase();
  return letter ? { kind: 'initial', letter } : { kind: 'illustration' };
}

export function Logo({
  uri,
  name,
}: {
  uri?: string | null | undefined;
  name?: string | undefined;
}) {
  const { palette } = useFlow();
  const top = welcomeTop(uri, name);
  if (top.kind === 'logo')
    return (
      <Image
        source={{ uri: top.uri }}
        style={s.brandLogo}
        resizeMode="contain"
        accessibilityLabel={name ?? ''}
      />
    );
  if (top.kind === 'initial')
    return (
      <View style={[s.initial, { backgroundColor: palette.acc }]}>
        <Txt style={{ color: palette.onAcc, fontSize: 24, fontWeight: '500' }}>
          {top.letter}
        </Txt>
      </View>
    );
  // Decorative, and drawn bare: no surface box as under the other screens'
  // illustrations.
  return (
    <View
      style={s.welcomeIllo}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        xml={WELCOME_ILLUSTRATION}
        palette={palette}
        width={224}
        height={140}
      />
    </View>
  );
}

export const s = StyleSheet.create({
  root: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 60,
    paddingHorizontal: 16,
  },
  slot: { minWidth: 44, height: 44, justifyContent: 'center' },
  slotEnd: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    marginLeft: -10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: { flex: 1, height: 4, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  main: {
    flexGrow: 1,
    paddingTop: 8,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  center: { alignItems: 'center' },
  middle: { justifyContent: 'center', alignItems: 'center' },
  title: {
    fontSize: 27,
    lineHeight: 32,
    fontWeight: '500',
    letterSpacing: -0.6,
  },
  help: { fontSize: 17, lineHeight: 25, marginTop: 10, fontWeight: '400' },
  label: {
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 0.9,
    marginTop: 28,
    marginBottom: 10,
  },
  foot: { paddingTop: 16, paddingHorizontal: 24, paddingBottom: 18, gap: 14 },
  small: { fontSize: 14 },
  secured: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  privacy: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  // No `flex: 1` here: in a column (the page foot) it gives the button a
  // zero basis, the foot is measured without it, and what follows the button
  // falls off the screen. Buttons sharing a row take `btnInRow`.
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 18,
  },
  btnText: { fontSize: 17.5, fontWeight: '500' },
  btns: { flexDirection: 'row', gap: 12 },
  btnInRow: { flex: 1 },
  tips: { marginTop: 22, gap: 14 },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tipIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipText: { fontSize: 17, fontWeight: '400', flexShrink: 1 },
  illo: { marginTop: 22, padding: 10, alignItems: 'center' },
  disc: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  welcomeIllo: { marginTop: 4, marginBottom: 16 },
  brandLogo: { width: 200, height: 64, marginTop: 12, marginBottom: 20 },
  initial: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginTop: 12,
    marginBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
