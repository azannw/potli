import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, R } from './theme';
import { firstName, signed } from './money';

// ---------------------------------------------------------------- text

type Variant = 'hero' | 'h1' | 'title' | 'body' | 'bodyMedium' | 'label' | 'meta' | 'button';

const TEXT: Record<Variant, TextStyle> = {
  hero: { fontFamily: F.semibold, fontSize: 44, lineHeight: 50, letterSpacing: -1.4, color: C.fg },
  h1: { fontFamily: F.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.5, color: C.fg },
  title: { fontFamily: F.semibold, fontSize: 18, lineHeight: 24, color: C.fg },
  body: { fontFamily: F.regular, fontSize: 16, lineHeight: 22, color: C.fg },
  bodyMedium: { fontFamily: F.medium, fontSize: 16, lineHeight: 22, color: C.fg },
  label: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: C.mute },
  meta: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.mute },
  button: { fontFamily: F.semibold, fontSize: 16, lineHeight: 20, color: C.fg },
};

export function T({
  v = 'body',
  style,
  children,
  numberOfLines,
}: {
  v?: Variant;
  style?: StyleProp<TextStyle>;
  children: React.ReactNode;
  numberOfLines?: number;
}) {
  return (
    <Text style={[TEXT[v], { fontVariant: ['tabular-nums'] }, style]} numberOfLines={numberOfLines} allowFontScaling>
      {children}
    </Text>
  );
}

/** Big amount with a small muted currency, e.g. Rs 50,800 */
export function Amount({ text, size = 44 }: { text: string; size?: number }) {
  return (
    <Text style={[TEXT.hero, { fontSize: size, lineHeight: size + 6, fontVariant: ['tabular-nums'] }]}>
      <Text style={{ fontFamily: F.medium, fontSize: size / 2, color: C.mute, letterSpacing: 0 }}>Rs </Text>
      {text}
    </Text>
  );
}

// ---------------------------------------------------------------- layout

export function Screen({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return <View style={[{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }, style]}>{children}</View>;
}

export function Bottom({ children, border }: { children: React.ReactNode; border?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: Math.max(insets.bottom, 12) + 12,
        gap: 10,
        backgroundColor: C.bg,
        borderTopWidth: border ? StyleSheet.hairlineWidth : 0,
        borderTopColor: C.line,
      }}>
      {children}
    </View>
  );
}

export function Header({
  title,
  onBack,
  backLabel,
  right,
  closeIcon,
}: {
  title?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: React.ReactNode;
  closeIcon?: boolean;
}) {
  return (
    <View style={s.header}>
      <View style={{ minWidth: 44, alignItems: 'flex-start' }}>
        {onBack && backLabel ? (
          <Pressable onPress={onBack} style={({ pressed }) => [s.pill, pressed && { backgroundColor: C.card2 }]} hitSlop={6}>
            <Icon name="back" size={18} />
            <T v="bodyMedium" style={{ fontSize: 14 }}>
              {backLabel}
            </T>
          </Pressable>
        ) : onBack ? (
          <IconButton name={closeIcon ? 'close' : 'back'} onPress={onBack} label={closeIcon ? 'Close' : 'Back'} />
        ) : null}
      </View>
      {title ? (
        <T v="bodyMedium" style={{ fontFamily: F.semibold }}>
          {title}
        </T>
      ) : null}
      <View style={{ minWidth: 44, alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'flex-end' }}>{right}</View>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Row({
  children,
  onPress,
  last,
  chevron,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
  chevron?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const body = (
    <>
      {children}
      {chevron ? <Icon name="chevron" size={18} color={C.mute} /> : null}
    </>
  );
  const rowStyle = [s.row, !last && s.rowLine, style];
  if (!onPress) return <View style={rowStyle}>{body}</View>;
  return (
    <Pressable onPress={onPress} android_ripple={{ color: C.card2 }} style={rowStyle}>
      {body}
    </Pressable>
  );
}

export function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={s.section}>
      <T v="label">{children}</T>
      {right}
    </View>
  );
}

// ---------------------------------------------------------------- controls

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  icon,
  style,
  small,
}: {
  label: string;
  onPress?: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const primary = kind === 'primary';
  const fg = primary ? C.on : kind === 'danger' ? C.danger : C.fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        small && { height: 44 },
        { backgroundColor: primary ? C.fg : C.card },
        pressed && { opacity: 0.82, transform: [{ scale: 0.985 }] },
        disabled && { opacity: 0.32 },
        style,
      ]}>
      {icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <T v="button" style={{ color: fg, fontSize: small ? 15 : 16 }}>
        {label}
      </T>
    </Pressable>
  );
}

export function IconButton({ name, onPress, label, color }: { name: IconName; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [s.iconButton, pressed && { backgroundColor: C.card2 }]}>
      <Icon name={name} size={22} color={color} />
    </Pressable>
  );
}

export type InputRef = React.ComponentRef<typeof TextInput>;

export const Input = React.forwardRef<InputRef, TextInputProps & { big?: boolean }>(function Input(
  { style, big, ...props },
  ref,
) {
  return (
    <TextInput
      ref={ref}
      placeholderTextColor="#6a6f77"
      selectionColor={C.fg}
      cursorColor={C.fg}
      style={[s.input, big && s.inputBig, style]}
      {...props}
    />
  );
});

export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ key: K; label: string; a11y?: string }>;
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <View style={s.segs} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.a11y ?? o.label}
            style={[s.seg, on && s.segOn]}>
            <T v="bodyMedium" style={{ fontSize: 14, color: on ? C.fg : C.mute }}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[s.chip, on && { backgroundColor: C.fg }]}>
      <T v="bodyMedium" style={{ fontSize: 15, color: on ? C.on : C.fg }}>
        {label}
      </T>
    </Pressable>
  );
}

export function Check({ on }: { on: boolean }) {
  return (
    <View style={[s.check, on && { backgroundColor: C.fg, borderColor: C.fg }]}>
      {on ? (
        <Svg width={14} height={14} viewBox="0 0 24 24">
          <Path d="M5 12l5 5 9-10" stroke={C.on} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- icons

export type IconName =
  | 'back'
  | 'chevron'
  | 'close'
  | 'plus'
  | 'minus'
  | 'share'
  | 'copy'
  | 'trash'
  | 'check'
  | 'arrow'
  | 'people';

const PATHS: Record<IconName, string[]> = {
  back: ['M15 18l-6-6 6-6'],
  chevron: ['M9 6l6 6-6 6'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  share: ['M12 15V3', 'M8 7l4-4 4 4', 'M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7'],
  copy: ['M11 9h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z', 'M5 15V6a2 2 0 0 1 2-2h9'],
  trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3'],
  check: ['M5 12l5 5 9-10'],
  arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
  people: ['M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M22 20v-1a4 4 0 0 0-3-3.9', 'M16 3.1a4 4 0 0 1 0 7.8'],
};

export function Icon({ name, size = 22, color = C.fg, stroke = 1.8 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {PATHS[name].map((d, i) => (
        <Path key={i} d={d} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

// ---------------------------------------------------------------- people as circles

/**
 * One member as a round button with their name in it. Used to pick who paid,
 * who an expense was for, and who paid whom. `sub` is a line under the circle
 * (a share of the amount); pass '' to keep the space, undefined for none.
 */
export function Person({ name, on, onPress, sub }: { name: string; on: boolean; onPress: () => void; sub?: string }) {
  const label = firstName(name);
  const size = label.length <= 5 ? 15 : label.length <= 7 ? 13 : 11.5;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={name}
      hitSlop={4}
      style={{ width: 70, alignItems: 'center', gap: 6 }}>
      {({ pressed }) => (
        <>
          <View style={[s.person, on && s.personOn, pressed && { transform: [{ scale: 0.94 }] }]}>
            <T v="bodyMedium" numberOfLines={1} style={{ fontSize: size, maxWidth: 58, color: on ? C.on : C.mute, fontFamily: F.semibold }}>
              {label}
            </T>
          </View>
          {sub !== undefined ? (
            <T v="meta" numberOfLines={1} style={{ fontSize: 12.5, color: C.fg }}>
              {sub || ' '}
            </T>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export function People({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 14 }}>{children}</View>;
}

// ---------------------------------------------------------------- logo (÷ on a 5x5 grid)

const LOGO: string[] = [
  '..c..',
  '.....',
  'abcba',
  '.....',
  '..c..',
];

export function Logo({ size = 36 }: { size?: number }) {
  const fill: Record<string, string> = { '.': C.card2, a: C.neg, b: C.mute, c: C.fg };
  return (
    <Svg width={size} height={size} viewBox="0 0 108 108">
      <Rect width={108} height={108} rx={25} fill={C.card} />
      {LOGO.flatMap((row, r) =>
        row.split('').map((ch, c) => (
          <Rect key={`${r}-${c}`} x={18 + c * 15} y={18 + r * 15} width={12} height={12} rx={3} fill={fill[ch]} />
        )),
      )}
    </Svg>
  );
}

// ---------------------------------------------------------------- balance chart

export function BalanceChart({ rows }: { rows: Array<{ id: string; name: string; value: number }> }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <Card style={{ paddingVertical: 6 }}>
      {rows.map((r) => {
        const pct = (Math.abs(r.value) / max) * 46;
        return (
          <View
            key={r.id}
            style={s.brow}
            accessible
            accessibilityLabel={`${r.name}: ${r.value > 0 ? 'gets back' : r.value < 0 ? 'owes' : 'settled'} ${signed(r.value)}`}>
            <T v="bodyMedium" style={{ width: 64, fontSize: 15 }} numberOfLines={1}>
              {r.name}
            </T>
            <View style={s.track}>
              <View style={s.axis} />
              {r.value > 0 ? <View style={[s.pos, { width: `${Math.max(pct, 1.5)}%` }]} /> : null}
              {r.value < 0 ? <View style={[s.neg, { width: `${Math.max(pct, 1.5)}%` }]} /> : null}
            </View>
            <T v="bodyMedium" style={{ width: 84, textAlign: 'right', fontSize: 15, color: r.value === 0 ? C.mute : C.fg }}>
              {signed(r.value)}
            </T>
          </View>
        );
      })}
    </Card>
  );
}

export const s = StyleSheet.create({
  header: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 12, paddingRight: 6 },
  pill: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 8, paddingRight: 14, borderRadius: 18, backgroundColor: C.card },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: R.card, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 8 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 20, paddingBottom: 8, paddingHorizontal: 4 },
  button: { height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20 },
  input: {
    height: 52,
    borderRadius: R.input,
    backgroundColor: C.card,
    color: C.fg,
    paddingHorizontal: 16,
    fontFamily: F.medium,
    fontSize: 16,
  },
  inputBig: { height: 64, backgroundColor: 'transparent', paddingHorizontal: 0, fontFamily: F.semibold, fontSize: 44, letterSpacing: -1.4 },
  segs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12, backgroundColor: C.card },
  seg: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: C.soft },
  chip: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  person: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.card, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  personOn: { backgroundColor: C.fg, borderColor: C.fg },
  brow: { flexDirection: 'row', alignItems: 'center', height: 40, gap: 10 },
  track: { flex: 1, height: 40 },
  axis: { position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, backgroundColor: C.line2 },
  pos: { position: 'absolute', left: '50%', top: 15, height: 10, borderTopRightRadius: 5, borderBottomRightRadius: 5, backgroundColor: C.fg },
  neg: { position: 'absolute', right: '50%', top: 15, height: 10, borderTopLeftRadius: 5, borderBottomLeftRadius: 5, backgroundColor: C.neg },
});
