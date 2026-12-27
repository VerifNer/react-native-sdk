// The few pieces Nafa's screens are made of.
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
  View,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { AccountStatus } from '../api';
import { C, F } from '../theme';

export function T({
  style,
  children,
  numberOfLines,
}: {
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
}) {
  return (
    <Text style={[s.text, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  busy,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'outline' | 'ghost';
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.btn,
        primary && { backgroundColor: C.accent },
        kind === 'outline' && { borderWidth: 1, borderColor: '#333842' },
        kind === 'ghost' && { height: 44 },
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.85 },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? C.onAccent : C.text} />
      ) : (
        <T
          style={[
            s.btnText,
            { color: primary ? C.onAccent : kind === 'ghost' ? C.mid : C.text },
            kind === 'ghost' && { fontSize: 13, fontFamily: F.regular },
          ]}
        >
          {label}
        </T>
      )}
    </Pressable>
  );
}

const BADGE: Record<
  AccountStatus,
  { label: string; fg: string; bg: string; icon: 'shield' | 'clock' | 'alert' }
> = {
  unverified: {
    label: 'Identité non vérifiée',
    fg: C.warn,
    bg: C.warnBg,
    icon: 'alert',
  },
  pending: {
    label: 'Vérification en cours',
    fg: C.info,
    bg: C.infoBg,
    icon: 'clock',
  },
  review: {
    label: 'En cours d’examen',
    fg: C.info,
    bg: C.infoBg,
    icon: 'clock',
  },
  verified: {
    label: 'Identité vérifiée',
    fg: C.ok,
    bg: C.okBg,
    icon: 'shield',
  },
  rejected: { label: 'Non confirmée', fg: C.bad, bg: C.badBg, icon: 'alert' },
};

/** The account's state, as the server holds it. Colour plus icon plus words. */
export function StatusBadge({ status }: { status: AccountStatus }) {
  const b = BADGE[status];
  return (
    <View
      accessible
      accessibilityLabel={b.label}
      style={[s.badge, { backgroundColor: b.bg }]}
    >
      <Icon name={b.icon} color={b.fg} size={14} />
      <T style={[s.badgeText, { color: b.fg }]}>{b.label}</T>
    </View>
  );
}

type IconName =
  | 'shield'
  | 'clock'
  | 'alert'
  | 'check'
  | 'lock'
  | 'phone'
  | 'arrow'
  | 'user'
  | 'code'
  | 'close'
  | 'send'
  | 'cash'
  | 'card';

export function Icon({
  name,
  color = C.text,
  size = 18,
}: {
  name: IconName;
  color?: string;
  size?: number;
}) {
  const p = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'shield' && (
        <>
          <Path {...p} d="M12 3l7 3v6c0 4.2-3 7.4-7 9-4-1.6-7-4.8-7-9V6l7-3z" />
          <Path {...p} d="M8.5 12l2.5 2.5 4.5-5" />
        </>
      )}
      {name === 'clock' && (
        <>
          <Circle {...p} cx={12} cy={12} r={9} />
          <Path {...p} d="M12 7v5l3 2" />
        </>
      )}
      {name === 'alert' && (
        <>
          <Circle {...p} cx={12} cy={12} r={9} />
          <Path {...p} d="M12 7v6M12 16.5v.5" />
        </>
      )}
      {name === 'check' && (
        <Path {...p} strokeWidth={2.6} d="M5 12.5l4.5 4.5L19 7.5" />
      )}
      {name === 'lock' && (
        <>
          <Rect {...p} x={5} y={11} width={14} height={9} rx={2} />
          <Path {...p} d="M8 11V8a4 4 0 0 1 8 0v3" />
        </>
      )}
      {name === 'phone' && (
        <>
          <Rect {...p} x={7} y={3} width={10} height={18} rx={2} />
          <Path {...p} d="M11 18h2" />
        </>
      )}
      {name === 'arrow' && <Path {...p} d="M4 12h10M10 7l5 5-5 5M18 5v14" />}
      {name === 'user' && (
        <>
          <Circle {...p} cx={12} cy={9} r={3.5} />
          <Path {...p} d="M5.5 20c1-3.5 3.6-5 6.5-5s5.5 1.5 6.5 5" />
        </>
      )}
      {name === 'code' && <Path {...p} d="M8 9l-4 3 4 3M16 9l4 3-4 3" />}
      {name === 'close' && <Path {...p} d="M6 6l12 12M18 6L6 18" />}
      {name === 'send' && <Path {...p} d="M4 12l16-7-6 16-3-6-7-3z" />}
      {name === 'cash' && (
        <>
          <Rect {...p} x={3} y={6} width={18} height={12} rx={2} />
          <Circle {...p} cx={12} cy={12} r={2.5} />
        </>
      )}
      {name === 'card' && (
        <>
          <Rect {...p} x={3} y={5.5} width={18} height={13} rx={2} />
          <Path {...p} d="M3 10h18M7 15h3" />
        </>
      )}
    </Svg>
  );
}

const s = StyleSheet.create({
  text: { color: C.text, fontFamily: F.regular, fontSize: 15 },
  btn: {
    height: 54,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  btnText: { fontFamily: F.medium, fontSize: 16 },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  badgeText: { fontFamily: F.medium, fontSize: 13 },
});
