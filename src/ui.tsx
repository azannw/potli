import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityRole,
  ActivityIndicator,
  Animated,
  PanResponder,
  BackHandler,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from './theme';

// ---------------------------------------------------------------- text

type Variant =
  | 'big' // 38, the one number on a screen
  | 'root' // 24, tab titles
  | 'nav' // 17, titles in the top bar
  | 'body' // 16, row titles
  | 'medium' // 16, emphasised row values
  | 'sub' // 13, the line under a row title
  | 'label' // 12.5, labels above figures and section heads
  | 'fig'; // 17, figures in a row of three

const TEXT: Record<Variant, TextStyle> = {
  big: { fontFamily: F.semibold, fontSize: 38, lineHeight: 44, letterSpacing: -1.3, color: C.fg },
  root: { fontFamily: F.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: C.fg },
  nav: { fontFamily: F.semibold, fontSize: 17, lineHeight: 22, color: C.fg },
  body: { fontFamily: F.regular, fontSize: 16, lineHeight: 21, color: C.fg },
  medium: { fontFamily: F.medium, fontSize: 16, lineHeight: 21, color: C.fg },
  sub: { fontFamily: F.regular, fontSize: 13, lineHeight: 17, color: C.fg3 },
  label: { fontFamily: F.regular, fontSize: 12.5, lineHeight: 16, color: C.fg3 },
  fig: { fontFamily: F.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: C.fg },
};

export function T({
  v = 'body',
  style,
  children,
  lines,
  selectable,
}: {
  v?: Variant;
  style?: StyleProp<TextStyle>;
  children: React.ReactNode;
  lines?: number;
  selectable?: boolean;
}) {
  return (
    <Text style={[TEXT[v], tnum, style]} numberOfLines={lines} selectable={selectable} maxFontSizeMultiplier={1.4}>
      {children}
    </Text>
  );
}
const tnum: TextStyle = { fontVariant: ['tabular-nums'] };

/** The one big amount on a screen: a muted "Rs", then the number. Shrinks for long numbers. */
export function Big({ value, prefix = 'Rs', style }: { value: string; prefix?: string; style?: StyleProp<TextStyle> }) {
  const size = value.length <= 9 ? 38 : value.length <= 12 ? 32 : 26;
  return (
    <Text
      style={[TEXT.big, tnum, { fontSize: size, lineHeight: size + 6 }, style]}
      numberOfLines={1}
      maxFontSizeMultiplier={1.2}>
      {prefix ? (
        <Text style={{ fontFamily: F.medium, fontSize: 17, color: C.fg3, letterSpacing: 0 }}>{prefix} </Text>
      ) : null}
      {value}
    </Text>
  );
}

// ---------------------------------------------------------------- layout

export function Screen({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return <View style={[{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }, style]}>{children}</View>;
}

/** Space under the last thing on a screen, clear of the system bar. */
export function useBottomGap(extra = 0) {
  return useSafeAreaInsets().bottom + extra;
}

/**
 * A form's main button, full width at the bottom where the thumb already is.
 * Put it last inside the screen (after its ScrollView, inside its
 * KeyboardAvoidingView) and it rides just above the keyboard.
 */
export function Footer({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [kb, setKb] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setKb(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setKb(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: kb ? 10 : Math.max(insets.bottom, 10) + 6 }}>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------- press

const APressable = Animated.createAnimatedComponent(Pressable);
const EASE_IN = Easing.bezier(0.2, 0.8, 0.2, 1);

/**
 * Anything pressable that should feel physical: it sinks a little while held and
 * springs back on release. `pressed` restyles it while held, usually a darker fill.
 */
export function Tap({
  onPress,
  onLongPress,
  delayLongPress,
  disabled,
  style,
  pressed,
  scale = 0.96,
  a11y,
  role = 'button',
  selected,
  hitSlop,
  keep,
  children,
}: {
  onPress?: () => void;
  onLongPress?: () => void;
  delayLongPress?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  pressed?: StyleProp<ViewStyle>;
  scale?: number;
  a11y?: string;
  role?: AccessibilityRole;
  selected?: boolean;
  hitSlop?: number;
  /** How far the finger may slip and still press it. */
  keep?: { top: number; bottom: number; left: number; right: number };
  children?: React.ReactNode;
}) {
  const v = useRef(new Animated.Value(1)).current;
  const [down, setDown] = useState(false);
  return (
    <APressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      disabled={disabled}
      hitSlop={hitSlop}
      pressRetentionOffset={keep}
      onPressIn={() => {
        setDown(true);
        Animated.timing(v, { toValue: scale, duration: 110, easing: EASE_IN, useNativeDriver: true }).start();
      }}
      onPressOut={() => {
        setDown(false);
        Animated.spring(v, { toValue: 1, speed: 16, bounciness: 7, useNativeDriver: true }).start();
      }}
      accessibilityRole={role}
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !!disabled, selected }}
      style={[style, down && pressed, { transform: [{ scale: v }] }]}>
      {children}
    </APressable>
  );
}

/**
 * An icon as a button. `plain` sits in a top bar: 44 px, a grey circle while held.
 * `tile` sits in a row or a sheet on a soft grey circle. `pri` is Save or Done:
 * a white circle with a tick, grey until the form is ready.
 * `dim` keeps it pressable but faded, for an action that can say why it cannot run.
 */
export function IconBtn({
  icon,
  onPress,
  onLongPress,
  a11y,
  kind = 'plain',
  disabled,
  dim,
  color,
  busy,
  style,
}: {
  icon: IconName;
  onPress: () => void;
  onLongPress?: () => void;
  a11y: string;
  kind?: 'plain' | 'tile' | 'pri';
  disabled?: boolean;
  dim?: boolean;
  color?: string;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const off = kind === 'pri' && disabled;
  const box = kind === 'plain' ? s.ib : kind === 'tile' ? s.ibTile : s.ibPri;
  const tint = color ?? (kind === 'pri' ? (off ? C.fg3 : C.on) : kind === 'tile' ? C.fg2 : C.fg);
  return (
    <Tap
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled || busy}
      a11y={a11y}
      hitSlop={kind === 'plain' ? 4 : 6}
      scale={kind === 'plain' ? 0.88 : 0.92}
      style={[box, off && { backgroundColor: C.s2 }, dim && { opacity: 0.35 }, style]}
      pressed={{ backgroundColor: kind === 'pri' ? '#cfd0d4' : kind === 'tile' ? C.line2 : C.s2 }}>
      {busy ? (
        <ActivityIndicator size="small" color={C.fg3} />
      ) : (
        <Icon name={icon} size={kind === 'plain' ? 22 : 20} color={tint} stroke={kind === 'pri' ? 2.4 : 1.8} />
      )}
    </Tap>
  );
}

type NavAction =
  | { label: string; onPress: () => void; strong?: boolean; disabled?: boolean; danger?: boolean }
  | { icon: IconName; onPress: () => void; a11y: string; primary?: boolean; disabled?: boolean; danger?: boolean; hidden?: boolean; busy?: boolean };

function NavItem({ a }: { a: NavAction }) {
  if ('icon' in a) {
    return (
      <IconBtn
        icon={a.icon}
        onPress={a.onPress}
        a11y={a.a11y}
        kind={a.primary ? 'pri' : 'plain'}
        disabled={a.disabled}
        busy={a.busy}
        color={a.danger ? C.warn : undefined}
        style={[a.primary && { marginHorizontal: 4 }, a.hidden && s.unseen]}
      />
    );
  }
  return (
    <Pressable
      onPress={a.onPress}
      disabled={a.disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!a.disabled }}
      style={({ pressed }) => [s.navText, pressed && { opacity: 0.5 }]}>
      <Text
        style={[
          s.navLabel,
          a.strong && { color: C.fg, fontFamily: F.semibold },
          a.danger && { color: C.warn },
          a.disabled && { color: C.fg3, opacity: 0.6 },
        ]}
        maxFontSizeMultiplier={1.3}>
        {a.label}
      </Text>
    </Pressable>
  );
}

/**
 * The top bar. Actions are words or plain icons, never filled buttons.
 * `root` shows a large title on the left (tab screens); otherwise the title is centred.
 */
export function Nav({
  title,
  sub,
  back,
  left,
  right = [],
  root,
  titleNode,
}: {
  title?: string;
  sub?: string;
  back?: () => void;
  left?: NavAction;
  right?: NavAction[];
  root?: boolean;
  titleNode?: React.ReactNode;
}) {
  if (root) {
    return (
      <View style={[s.nav, { paddingLeft: 16 }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {titleNode ?? (
            <T v="root" lines={1}>
              {title}
            </T>
          )}
        </View>
        <View style={s.navSide}>
          {right.map((a, i) => (
            <NavItem key={i} a={a} />
          ))}
        </View>
      </View>
    );
  }
  const l: NavAction | undefined = left ?? (back ? { icon: 'back', onPress: back, a11y: 'Back' } : undefined);
  return (
    <View style={s.nav}>
      <View style={[s.navSide, { justifyContent: 'flex-start', paddingLeft: 4 }]}>{l ? <NavItem a={l} /> : null}</View>
      <View style={s.navMid} pointerEvents={titleNode ? 'box-none' : 'none'}>
        {titleNode}
        {title ? (
          <T v="nav" lines={1} style={{ textAlign: 'center' }}>
            {title}
          </T>
        ) : null}
        {sub ? (
          <T v="label" lines={1} style={{ textAlign: 'center' }}>
            {sub}
          </T>
        ) : null}
      </View>
      <View style={s.navSide}>
        {right.map((a, i) => (
          <NavItem key={i} a={a} />
        ))}
      </View>
    </View>
  );
}

/** Underline tabs. */
export function Tabs<K extends string>({
  tabs,
  value,
  onChange,
  style,
  tint,
}: {
  tabs: Array<{ key: K; label: string }>;
  value: K;
  onChange: (k: K) => void;
  style?: StyleProp<ViewStyle>;
  /** Colour of the chosen tab and its line: Expense red, Income blue. */
  tint?: string;
}) {
  // Each tab takes an equal share of the width with its name in the middle of it,
  // so two tabs sit at a quarter and three quarters, never bunched on the left.
  return (
    <View style={[s.tabs, style]} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            hitSlop={{ top: 6, bottom: 2 }}
            style={({ pressed }) => [s.tab, pressed && !on && { opacity: 0.6 }]}>
            <View style={s.tabIn}>
              <Text style={[s.tabText, on && s.tabOn, on && tint ? { color: tint } : null]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {t.label}
              </Text>
              {on ? <View style={[s.tabBar, tint ? { backgroundColor: tint } : null]} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- rows

/** Edge-to-edge row with a hairline under it, inset 16 on the left. */
export function Row({
  title,
  sub,
  value,
  valueSub,
  muted,
  onPress,
  onLongPress,
  chevron,
  left,
  right,
  style,
  last,
  titleStyle,
  a11y,
}: {
  title?: React.ReactNode;
  sub?: React.ReactNode;
  value?: React.ReactNode;
  valueSub?: React.ReactNode;
  muted?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  chevron?: boolean;
  left?: React.ReactNode;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  last?: boolean;
  titleStyle?: StyleProp<TextStyle>;
  a11y?: string;
}) {
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {typeof title === 'string' ? (
          <T lines={1} style={[muted && { color: C.fg3 }, titleStyle]}>
            {title}
          </T>
        ) : (
          title
        )}
        {sub ? (
          typeof sub === 'string' ? (
            <T v="sub" lines={1}>
              {sub}
            </T>
          ) : (
            sub
          )
        ) : null}
      </View>
      {value !== undefined || valueSub ? (
        <View style={{ alignItems: 'flex-end', gap: 2, flexShrink: 0, maxWidth: '55%' }}>
          {typeof value === 'string' ? (
            <T lines={1} style={muted && { color: C.fg3 }}>
              {value}
            </T>
          ) : (
            value
          )}
          {valueSub ? (
            <T v="sub" lines={1}>
              {valueSub}
            </T>
          ) : null}
        </View>
      ) : null}
      {right}
      {chevron ? <Icon name="chevR" size={18} color={C.fg3} /> : null}
    </>
  );
  const st = [s.row, style];
  const line = last ? null : <View style={s.rowLine} />;
  if (!onPress && !onLongPress) {
    return (
      <View style={st} accessible={!!a11y} accessibilityLabel={a11y}>
        {body}
        {line}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      android_ripple={{ color: C.s2 }}
      style={({ pressed }) => [st, pressed && { backgroundColor: C.s1 }]}>
      {body}
      {line}
    </Pressable>
  );
}

/** A day or section heading inside a list: label left, figure right, hairline under. */
export function Head({ left, right, style }: { left: string; right?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.head, style]}>
      <T v="label" style={{ color: C.fg2, fontFamily: F.medium }} lines={1}>
        {left}
      </T>
      {right ? (
        typeof right === 'string' ? (
          <T v="label" lines={1}>
            {right}
          </T>
        ) : (
          right
        )
      ) : null}
    </View>
  );
}

/** A small grey heading above a block. */
export function Label({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <T v="label" style={[{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8 }, style]}>
      {children}
    </T>
  );
}

/** Grouped settings rows on a slightly lighter ground. */
export function Box({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[s.box, style]}>
      {items.map((child, i) => (
        <React.Fragment key={i}>
          {child}
          {i < items.length - 1 ? <View style={s.boxLine} /> : null}
        </React.Fragment>
      ))}
    </View>
  );
}

/** One line in a Box: label left, value or control right. */
export function Item({
  label,
  value,
  onPress,
  chevron,
  right,
  strong: _strong,
  danger,
  disabled,
  sub,
}: {
  label: string;
  value?: string;
  onPress?: () => void;
  chevron?: boolean;
  right?: React.ReactNode;
  strong?: boolean;
  danger?: boolean;
  disabled?: boolean;
  sub?: string;
}) {
  const body = (
    <>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T
          lines={1}
          style={[
            { color: C.fg },
            danger && { color: C.warn },
            disabled && { color: C.fg3 },
          ]}>
          {label}
        </T>
        {sub ? (
          <T v="sub" lines={2}>
            {sub}
          </T>
        ) : null}
      </View>
      {value !== undefined ? (
        <T lines={1} style={{ color: C.fg2, maxWidth: '55%' }}>
          {value}
        </T>
      ) : null}
      {right}
      {chevron ? <Icon name="chevR" size={18} color={C.fg3} /> : null}
    </>
  );
  if (!onPress) return <View style={s.item}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      android_ripple={{ color: C.s2 }}
      style={({ pressed }) => [s.item, pressed && { backgroundColor: C.s2 }]}>
      {body}
    </Pressable>
  );
}

/** Three small figures in a row: Income, Expenses, Balance. */
/**
 * The figures at the top of a page. With onPress, a tap hides them (an eye in each
 * place) and a tap on the eye shows them again.
 */
export function Figures({
  items,
  style,
  hidden,
  onPress,
}: {
  items: Array<{ label: string; value: string; color?: string }>;
  style?: StyleProp<ViewStyle>;
  hidden?: boolean;
  onPress?: () => void;
}) {
  const row = items.map((it) => (
    <React.Fragment key={it.label}>
      <View style={{ flex: 1, gap: 3, minWidth: 0, alignItems: 'center' }}>
        <T v="label" lines={1}>
          {it.label}
        </T>
        {hidden ? (
          <View style={{ height: 22, justifyContent: 'center' }}>
            <Icon name="eye" size={20} color={C.fg2} />
          </View>
        ) : (
          <Text
            style={[TEXT.fig, tnum, { fontSize: it.value.length <= 8 ? 17 : it.value.length <= 11 ? 15 : 13 }, it.color ? { color: it.color } : null]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}>
            {it.value}
          </Text>
        )}
      </View>
    </React.Fragment>
  ));
  if (!onPress) return <View style={[s.figs, style]}>{row}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={hidden ? 'Show the amounts' : 'Hide the amounts'}
      style={({ pressed }) => [s.figs, style, pressed && { opacity: 0.6 }]}>
      {row}
    </Pressable>
  );
}

export function Empty({ title, sub, action }: { title: string; sub?: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 32, paddingVertical: 48, gap: 6 }}>
      <T style={{ color: C.fg2, textAlign: 'center' }}>{title}</T>
      {sub ? (
        <T v="sub" style={{ textAlign: 'center' }}>
          {sub}
        </T>
      ) : null}
      {action ? <Button label={action.label} kind="sec" onPress={action.onPress} style={{ marginTop: 14, alignSelf: 'center' }} /> : null}
    </View>
  );
}

/** An action as a word in the body of a screen ("Settle up", "Adjust balance"). */
export function TextAction({
  label,
  onPress,
  muted,
  danger,
  style,
  disabled,
}: {
  label: string;
  onPress: () => void;
  muted?: boolean;
  danger?: boolean;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      style={({ pressed }) => [{ paddingVertical: 6 }, pressed && { opacity: 0.5 }, disabled && { opacity: 0.4 }, style]}>
      <Text
        style={{ fontFamily: F.medium, fontSize: 15, color: danger ? C.warn : muted ? C.fg2 : C.fg }}
        maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * A filled button with a word, for the step a screen exists for. `pri` is the one
 * main step (white); `sec` sits beside it or alone when the step is optional (soft grey).
 */
export function Button({
  label,
  icon,
  onPress,
  disabled,
  kind = 'pri',
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  kind?: 'pri' | 'sec';
  style?: StyleProp<ViewStyle>;
}) {
  const pri = kind === 'pri';
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      a11y={label}
      scale={0.97}
      style={[s.button, { backgroundColor: pri ? C.fg : C.s2 }, disabled && { opacity: 0.35 }, style]}
      pressed={{ backgroundColor: pri ? '#cfd0d4' : C.line2 }}>
      {icon ? <Icon name={icon} size={18} color={pri ? C.on : C.fg} stroke={1.9} /> : null}
      <Text style={[s.buttonText, { color: pri ? C.on : C.fg }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>
        {label}
      </Text>
    </Tap>
  );
}

// ---------------------------------------------------------------- controls

export function Switch({ on, onChange, a11y }: { on: boolean; onChange: (v: boolean) => void; a11y?: string }) {
  const x = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: on ? 1 : 0, duration: 140, useNativeDriver: true }).start();
  }, [on, x]);
  return (
    <Pressable
      onPress={() => onChange(!on)}
      hitSlop={10}
      accessibilityRole="switch"
      accessibilityLabel={a11y}
      accessibilityState={{ checked: on }}
      style={[s.sw, on && { backgroundColor: C.fg }]}>
      <Animated.View
        style={[
          s.swKnob,
          { backgroundColor: on ? C.on : C.fg3, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }) }] },
        ]}
      />
    </Pressable>
  );
}

export function Check({ on, size = 22 }: { on: boolean; size?: number }) {
  return (
    <View style={[s.check, { width: size, height: size }, on && { backgroundColor: C.fg, borderColor: C.fg }]}>
      {on ? <Icon name="ok" size={size - 7} color={C.on} stroke={2.6} /> : null}
    </View>
  );
}

/** The rounded-square + at the bottom right. */
export function Fab({ onPress, a11y = 'Add', bottom = 20 }: { onPress: () => void; a11y?: string; bottom?: number }) {
  return (
    <Tap onPress={onPress} a11y={a11y} scale={0.9} style={[s.fab, { bottom }]} pressed={{ backgroundColor: '#cfd0d4' }}>
      <Icon name="plus" size={26} color={C.on} stroke={2.2} />
    </Tap>
  );
}

/** A smaller, dark one on the left of the +: a second way to add. */
export function FabSide({ icon, onPress, a11y }: { icon: IconName; onPress: () => void; a11y: string }) {
  return (
    <Tap onPress={onPress} a11y={a11y} scale={0.9} style={s.fabSide} pressed={{ backgroundColor: C.line3 }}>
      <Icon name={icon} size={21} color={C.fg} stroke={1.8} />
    </Tap>
  );
}

export type InputRef = React.ComponentRef<typeof TextInput>;

/** A text field drawn as a line, not a box. */
export const Field = React.forwardRef<InputRef, TextInputProps & { big?: boolean; focusDelay?: number }>(function Field(
  { style, big, focusDelay, ...props },
  ref,
) {
  // Inside a sheet (a Modal), autoFocus fires before the window can take the
  // keyboard, so it is asked for once the sheet has slid up.
  const own = useRef<InputRef>(null);
  React.useImperativeHandle(ref, () => own.current as InputRef);
  useEffect(() => {
    if (focusDelay === undefined) return;
    const t = setTimeout(() => own.current?.focus(), focusDelay);
    const again = setTimeout(() => {
      if (!own.current?.isFocused()) own.current?.focus();
    }, focusDelay + 300);
    return () => {
      clearTimeout(t);
      clearTimeout(again);
    };
  }, [focusDelay]);
  return (
    <TextInput
      ref={own}
      placeholderTextColor={C.fg3}
      selectionColor={C.fg2}
      cursorColor={C.fg}
      maxFontSizeMultiplier={1.3}
      style={[s.field, big && s.fieldBig, style]}
      {...props}
    />
  );
});

/** Plain filled input, for forms with several fields. */
export const Input = React.forwardRef<InputRef, TextInputProps>(function Input({ style, ...props }, ref) {
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={C.fg3}
      selectionColor={C.fg2}
      cursorColor={C.fg}
      maxFontSizeMultiplier={1.3}
      style={[s.input, style]}
      {...props}
    />
  );
});

// ---------------------------------------------------------------- bottom sheet

type SheetAction =
  | { label: string; onPress: () => void }
  | { icon: IconName; a11y: string; onPress: () => void; primary?: boolean; disabled?: boolean };

/**
 * A sheet that slides up over a dimmed screen. Back and a tap on the dim close it.
 * Children render only while open.
 */
export function Sheet({
  open,
  onClose,
  title,
  right,
  children,
  keyboard,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  right?: SheetAction;
  children: React.ReactNode;
  keyboard?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [shown, setShown] = useState(open);
  const a = useRef(new Animated.Value(0)).current;
  const slideIn = () =>
    Animated.timing(a, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();

  useEffect(() => {
    if (open) {
      // A new window starts sliding once it is on screen (onShow); one still
      // closing just turns around.
      if (shown) slideIn();
      else setShown(true);
    } else if (shown) {
      Animated.timing(a, { toValue: 0, duration: 160, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(
        ({ finished }) => {
          // Reopened while closing: the opening animation stopped this one, keep the window.
          if (finished) setShown(false);
        },
      );
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shown) return null;
  const body = (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.scrim, opacity: a }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[
          s.sheet,
          { paddingBottom: Math.max(insets.bottom, 12) + 8 },
          { transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [winH, 0] }) }] },
        ]}>
        <View style={s.grab} />
        {title || right ? (
          <View style={s.sheetHead}>
            <T v="nav" style={{ fontSize: 16 }}>
              {title}
            </T>
            {right && 'icon' in right ? (
              <IconBtn
                icon={right.icon}
                a11y={right.a11y}
                onPress={right.onPress}
                kind={right.primary ? 'pri' : 'plain'}
                disabled={right.disabled}
                color={right.primary ? undefined : C.fg2}
                style={{ marginRight: -4 }}
              />
            ) : right ? (
              <TextAction label={right.label} onPress={right.onPress} muted />
            ) : null}
          </View>
        ) : null}
        {children}
      </Animated.View>
    </View>
  );
  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onClose}
      onShow={() => {
        if (open) slideIn();
      }}
      statusBarTranslucent
      navigationBarTranslucent>
      {keyboard ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </Modal>
  );
}

/** A grid of names in a sheet (categories, accounts). */
export function Tiles<T extends { id: string; name: string }>({
  items,
  value,
  onPick,
  cols = 3,
}: {
  items: T[];
  value?: string;
  onPick: (item: T) => void;
  cols?: number;
}) {
  return (
    <View style={s.tiles}>
      {items.map((it) => {
        const on = it.id === value;
        return (
          <View key={it.id} style={[s.tile, { width: `${100 / cols}%` }]}>
            <Tap
              onPress={() => onPick(it)}
              selected={on}
              a11y={it.name}
              style={[s.tileIn, on && { backgroundColor: C.fg }]}
              pressed={!on ? { backgroundColor: C.line2 } : undefined}>
              <Text style={[s.tileText, on && { color: C.on, fontFamily: F.medium }]} numberOfLines={2} maxFontSizeMultiplier={1.25}>
                {it.name}
              </Text>
            </Tap>
          </View>
        );
      })}
    </View>
  );
}

/** Rows of choices in a sheet, one ticked. */
export function Choices<K extends string | number>({
  items,
  value,
  onPick,
}: {
  items: Array<{ key: K; label: string; sub?: string }>;
  value?: K;
  onPick: (k: K) => void;
}) {
  return (
    <View>
      {items.map((it, i) => (
        <Row
          key={String(it.key)}
          title={it.label}
          sub={it.sub}
          onPress={() => onPick(it.key)}
          last={i === items.length - 1}
          right={it.key === value ? <Icon name="ok" size={20} color={C.fg} stroke={2.2} /> : null}
          style={{ minHeight: 50, backgroundColor: 'transparent' }}
        />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- toast

type ToastMsg = { text: string; action?: { label: string; onPress: () => void } };
let pushToast: ((m: ToastMsg) => void) | null = null;
let dropToast: ((m: ToastMsg) => void) | null = null;

/** Gives back what takes this one away before its time. */
export function toast(text: string, action?: ToastMsg['action']): () => void {
  const m = { text, action };
  pushToast?.(m);
  return () => dropToast?.(m);
}

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const a = useRef(new Animated.Value(0)).current;
  // Where the finger has thrown it: any way out (left, right, up, down) closes it.
  const pan = useRef(new Animated.ValueXY()).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const shown = useRef<ToastMsg | null>(null);

  const close = useRef(() => {
    if (timer.current) clearTimeout(timer.current);
    shown.current = null;
    setMsg(null);
    pan.setValue({ x: 0, y: 0 });
  }).current;

  useEffect(() => {
    dropToast = (m) => {
      if (shown.current === m) close();
    };
    pushToast = (m) => {
      pan.setValue({ x: 0, y: 0 });
      shown.current = m;
      setMsg(m);
      a.setValue(0);
      Animated.timing(a, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        Animated.timing(a, { toValue: 0, duration: 160, useNativeDriver: true }).start(({ finished }) => {
          if (finished) close();
        });
      }, m.action ? 5000 : 2600);
    };
    return () => {
      pushToast = null;
      dropToast = null;
    };
  }, [a, pan, close]);

  const swipe = useRef(
    PanResponder.create({
      // Only a drag takes it: a tap still reaches the action button.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_, g) => {
        const far = Math.abs(g.dx) > 70 || Math.abs(g.dy) > 36 || Math.abs(g.vx) > 0.7 || Math.abs(g.vy) > 0.7;
        if (!far) {
          Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false, bounciness: 6 }).start();
          return;
        }
        Animated.timing(pan, { toValue: { x: g.dx * 5, y: g.dy * 5 }, duration: 160, useNativeDriver: false }).start(close);
      },
      onPanResponderTerminate: () => Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start(),
    }),
  ).current;

  if (!msg) return null;
  const away = Animated.add(Animated.multiply(pan.x, pan.x), Animated.multiply(pan.y, pan.y));
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        s.toastWrap,
        { top: insets.top + 6, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] },
      ]}>
      <Animated.View
        {...swipe.panHandlers}
        style={[
          s.toast,
          {
            opacity: away.interpolate({ inputRange: [0, 22500], outputRange: [1, 0.2], extrapolate: 'clamp' }),
            transform: [{ translateX: pan.x }, { translateY: pan.y }],
          },
        ]}>
        <T style={{ flex: 1, fontSize: 15 }} lines={2}>
          {msg.text}
        </T>
        {msg.action ? (
          <TextAction
            label={msg.action.label}
            onPress={() => {
              msg.action?.onPress();
              close();
            }}
          />
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

/** Closes a screen's open sheet on Android Back before leaving the screen. */
export function useBackClose(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [open, close]);
}

// ---------------------------------------------------------------- icons

export type IconName =
  | 'back'
  | 'chevR'
  | 'chevL'
  | 'down'
  | 'up'
  | 'x'
  | 'plus'
  | 'ok'
  | 'search'
  | 'eye'
  | 'eyeOff'
  | 'list'
  | 'pie'
  | 'wallet'
  | 'people'
  | 'more'
  | 'cal'
  | 'repeat'
  | 'split'
  | 'del'
  | 'share'
  | 'copy'
  | 'trash'
  | 'lock'
  | 'swap'
  | 'note'
  | 'star'
  | 'bell'
  | 'uplus'
  | 'tag'
  | 'pen'
  | 'arrowUp'
  | 'arrowDown'
  | 'arrowR'
  | 'xfer'
  | 'carry'
  | 'paste'
  | 'join'
  | 'pin'
  | 'camera'
  | 'receipt'
  | 'monitor'
  | 'calc'
  | 'keys'
  | 'book';

const PATHS: Record<IconName, string[]> = {
  back: ['M10 6l-6 6 6 6', 'M4 12h16'],
  chevR: ['M9 5l7 7-7 7'],
  chevL: ['M15 5l-7 7 7 7'],
  down: ['M6 9l6 6 6-6'],
  up: ['M6 15l6-6 6 6'],
  x: ['M6 6l12 12', 'M18 6L6 18'],
  plus: ['M12 5v14', 'M5 12h14'],
  ok: ['M5 12.5l4.5 4.5L19 7.5'],
  search: ['M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z', 'M20 20l-4.2-4.2'],
  eye: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z', 'M14.8 12a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0z'],
  eyeOff: [
    'M3.5 3.5l17 17',
    'M10.6 5.6a9.8 9.8 0 0 1 1.4-.1c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8',
    'M6.4 6.9A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9.3 9.3 0 0 0 4.1-.9',
    'M9.9 9.9a3 3 0 0 0 4.2 4.2',
  ],
  list: ['M4 6h16', 'M4 12h16', 'M4 18h10'],
  pie: ['M20.5 12A8.5 8.5 0 1 1 12 3.5', 'M12 3.5V12h8.5', 'M20.5 12A8.5 8.5 0 0 0 12 3.5'],
  wallet: [
    'M5.5 6h13A2.5 2.5 0 0 1 21 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-8A2.5 2.5 0 0 1 5.5 6z',
    'M16 12.5h2',
    'M3 9.5h18',
  ],
  people: [
    'M12.2 8.5a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0z',
    'M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5',
    'M15.5 5.2a3.2 3.2 0 0 1 0 6.4',
    'M17.5 14.6c1.8.6 3 2.3 3.5 4.9',
  ],
  more: ['M5.5 12h.01', 'M12 12h.01', 'M18.5 12h.01'],
  cal: [
    'M6.5 5.5h11A2.5 2.5 0 0 1 20 8v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17V8a2.5 2.5 0 0 1 2.5-2.5z',
    'M4 10h16',
    'M9 3.5v4',
    'M15 3.5v4',
  ],
  repeat: ['M17 4l3 3-3 3', 'M4 11V9.5A2.5 2.5 0 0 1 6.5 7H20', 'M7 20l-3-3 3-3', 'M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5H4'],
  split: [
    'M11 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    'M19 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    'M3.5 19c.5-2.8 2.3-4.5 4.5-4.5',
    'M20.5 19c-.5-2.8-2.3-4.5-4.5-4.5',
  ],
  del: ['M9 6h11v12H9l-5-6z', 'M13 10l4 4', 'M17 10l-4 4'],
  share: ['M12 15V3', 'M8 7l4-4 4 4', 'M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7'],
  copy: [
    'M10.7 8.5h6.6a2.2 2.2 0 0 1 2.2 2.2v6.6a2.2 2.2 0 0 1-2.2 2.2h-6.6a2.2 2.2 0 0 1-2.2-2.2v-6.6a2.2 2.2 0 0 1 2.2-2.2z',
    'M15.5 8.5V6.2a1.7 1.7 0 0 0-1.7-1.7H6.2a1.7 1.7 0 0 0-1.7 1.7v7.6a1.7 1.7 0 0 0 1.7 1.7h2.3',
  ],
  trash: ['M4.5 7h15', 'M10 4h4', 'M6.5 7l.9 11.2A2 2 0 0 0 9.4 20h5.2a2 2 0 0 0 2-1.8L17.5 7'],
  lock: ['M7.5 11V8a4.5 4.5 0 0 1 9 0v3', 'M6.5 11h11A1.5 1.5 0 0 1 19 12.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-6A1.5 1.5 0 0 1 6.5 11z'],
  swap: ['M7 4L4 7l3 3', 'M4 7h13', 'M17 14l3 3-3 3', 'M20 17H7'],
  note: ['M5 7h14', 'M5 12h14', 'M5 17h8'],
  star: ['M12 3.8l2.5 5.1 5.6.8-4.05 3.95.95 5.6L12 16.6l-5 2.65.95-5.6L3.9 9.7l5.6-.8z'],
  bell: ['M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z', 'M10 20.5h4'],
  uplus: ['M13.2 8.5a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0z', 'M4 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5', 'M18.5 7.5v5', 'M16 10h5'],
  tag: [
    'M3.8 12.6V5.3a1.5 1.5 0 0 1 1.5-1.5h7.3l7.6 7.6a1.5 1.5 0 0 1 0 2.1l-5.2 5.2a1.5 1.5 0 0 1-2.1 0z',
    'M9.6 8.3a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0z',
  ],
  pen: ['M4 20l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19 4 20z'],
  arrowUp: ['M12 19V5', 'M6 11l6-6 6 6'],
  arrowDown: ['M12 5v14', 'M6 13l6 6 6-6'],
  arrowR: ['M5 12h14', 'M13 6l6 6-6 6'],
  xfer: ['M4 8h14', 'M14 4l4 4-4 4', 'M20 16H6', 'M10 12l-4 4 4 4'],
  carry: ['M6 5v6a3 3 0 0 0 3 3h10', 'M15 10l4 4-4 4'],
  join: ['M10 17l5-5-5-5', 'M15 12H3.5', 'M13 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5'],
  pin: ['M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z', 'M14.3 10a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0z'],
  camera: ['M4 8.5h3.2L8.8 6h6.4l1.6 2.5H20V19H4z', 'M15.5 13.2a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z'],
  receipt: ['M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z', 'M9 8.5h6', 'M9 12.5h6'],
  monitor: ['M5.5 4.5h13A2.5 2.5 0 0 1 21 7v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 14V7a2.5 2.5 0 0 1 2.5-2.5z', 'M8.5 20h7', 'M12 16.5V20'],
  keys: ['M5 5h5v5H5z', 'M14 5h5v5h-5z', 'M5 14h5v5H5z', 'M14 14h5v5h-5z'],
  book: ['M12 6.5C10.5 5.3 8.3 4.8 4 5v13c4.3-.2 6.5.3 8 1.5 1.5-1.2 3.7-1.7 8-1.5V5c-4.3-.2-6.5.3-8 1.5z', 'M12 6.5V19'],
  calc: [
    'M7 3h10a2.5 2.5 0 0 1 2.5 2.5v13A2.5 2.5 0 0 1 17 21H7a2.5 2.5 0 0 1-2.5-2.5v-13A2.5 2.5 0 0 1 7 3z',
    'M8.5 7.5h7',
    'M8.3 12a.45.45 0 1 0 .9 0a.45.45 0 1 0-.9 0',
    'M11.55 12a.45.45 0 1 0 .9 0a.45.45 0 1 0-.9 0',
    'M14.8 12a.45.45 0 1 0 .9 0a.45.45 0 1 0-.9 0',
    'M8.3 16a.45.45 0 1 0 .9 0a.45.45 0 1 0-.9 0',
    'M11.55 16a.45.45 0 1 0 .9 0a.45.45 0 1 0-.9 0',
    'M14.8 16a.45.45 0 1 0 .9 0a.45.45 0 1 0-.9 0',
  ],
  paste: [
    'M8.5 5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1.5',
    'M9.5 3.5h5a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-1a1 1 0 0 1 1-1z',
  ],
};

export function Icon({ name, size = 22, color = C.fg, stroke = 1.7 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  const sw = name === 'more' ? 2.8 : stroke;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {PATHS[name].map((d, i) => (
        <Path key={i} d={d} stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

// ---------------------------------------------------------------- logo: the potli, a tied money pouch

/** The pouch, then its tied top (the opening screen moves the two apart). */
export const POTLI = [
  'M12 8.6c-4.9 0-8 4.4-8 8.1 0 2.4 1.7 3.8 4.2 3.8h7.6c2.5 0 4.2-1.4 4.2-3.8 0-3.7-3.1-8.1-8-8.1z',
  'M8.7 3.6c1.2.4 2.2 1.2 3.3 2.4 1.1-1.2 2.1-2 3.3-2.4.5 1.4-.1 2.7-1.1 3.5h-4.4c-1-.8-1.6-2.1-1.1-3.5z',
];

/** The potli, filled. The app's mark, and the sign for money kept from earlier months. */
export function Potli({ size = 36, color = C.fg }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {POTLI.map((d) => (
        <Path key={d} d={d} fill={color} />
      ))}
    </Svg>
  );
}

export const Logo = Potli;

// ---------------------------------------------------------------- charts

/** A thin ring, slices in greys with small gaps. */
export function Donut({ values, colors, size = 176, width = 12 }: { values: number[]; colors: string[]; size?: number; width?: number }) {
  const r = (size - width) / 2;
  const c = 2 * Math.PI * r;
  const total = values.reduce((a, b) => a + b, 0);
  const gap = values.filter((v) => v > 0).length > 1 ? 2.5 : 0;
  let at = 0;
  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.s2} strokeWidth={width} fill="none" />
      {total > 0
        ? values.map((v, i) => {
            const len = (v / total) * c;
            const el = (
              <Circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={colors[Math.min(i, colors.length - 1)]}
                strokeWidth={width}
                strokeDasharray={`${Math.max(len - gap, 0.6)} ${c}`}
                strokeDashoffset={-at}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            at += len;
            return el;
          })
        : null}
    </Svg>
  );
}

/** Thin progress line; `over` turns it warn. */
export function Track({ pct, over, height = 4, style }: { pct: number; over?: boolean; height?: number; style?: StyleProp<ViewStyle> }) {
  const w = Math.max(0, Math.min(1, pct));
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: C.s2, overflow: 'hidden' }, style]}>
      <View style={{ width: `${w * 100}%`, height: '100%', backgroundColor: over ? C.expense : C.fg2 }} />
    </View>
  );
}

/** Six bars for six months; the last one (this month) in full white. */
export function Bars({ items, height = 110 }: { items: Array<{ label: string; value: number; on?: boolean }>; height?: number }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, height: height + 22, paddingHorizontal: 16 }}>
      {items.map((it, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
          <View
            style={{
              width: '100%',
              maxWidth: 26,
              height: Math.max(2, (it.value / max) * height),
              borderTopLeftRadius: 4,
              borderTopRightRadius: 4,
              borderBottomLeftRadius: 1,
              borderBottomRightRadius: 1,
              backgroundColor: it.on ? C.fg : C.line2,
            }}
          />
          <T v="label" style={{ fontSize: 11.5, color: it.on ? C.fg2 : C.fg3 }}>
            {it.label}
          </T>
        </View>
      ))}
    </View>
  );
}

/** A balance line across months. */
export function Line({ values, height = 96, width }: { values: number[]; height?: number; width: number }) {
  if (values.length < 2 || width <= 0) return <View style={{ height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 5;
  const step = (width - pad * 2) / (values.length - 1);
  const y = (v: number) => 6 + (1 - (v - min) / span) * (height - 12);
  const d = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${(pad + i * step).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const last = values.length - 1;
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={C.fg2} strokeWidth={1.6} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={pad + last * step} cy={y(values[last])} r={3.5} fill={C.fg} />
    </Svg>
  );
}

/** A balance as a line out from the middle: right for plus, left for minus. */
export function SideBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(Math.abs(value) / max, 1) * 50 : 0;
  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: C.s2, marginTop: 8 }}>
      {value > 0 ? (
        <View style={{ position: 'absolute', left: '50%', width: `${Math.max(pct, 1)}%`, height: 4, borderRadius: 2, backgroundColor: C.income }} />
      ) : value < 0 ? (
        <View style={{ position: 'absolute', right: '50%', width: `${Math.max(pct, 1)}%`, height: 4, borderRadius: 2, backgroundColor: C.expense }} />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- styles

export const s = StyleSheet.create({
  nav: { height: 52, flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
  navSide: { minWidth: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  navMid: { flex: 1, alignItems: 'center', minWidth: 0, paddingHorizontal: 4 },
  ib: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  unseen: { opacity: 0 },
  ibTile: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.s1 },
  ibPri: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: C.fg },
  navText: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  navLabel: { fontFamily: F.regular, fontSize: 16, color: C.fg2 },
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line,
  },
  tab: { flex: 1, minWidth: 0, alignItems: 'center' },
  tabIn: { maxWidth: '100%', paddingTop: 10, paddingBottom: 11 },
  tabText: { fontFamily: F.regular, fontSize: 15, color: C.fg3 },
  tabOn: { color: C.fg, fontFamily: F.medium },
  tabBar: { position: 'absolute', left: 0, right: 0, bottom: -0.5, height: 2, borderRadius: 1, backgroundColor: C.fg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 9, paddingHorizontal: 16 },
  rowLine: { position: 'absolute', left: 16, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: C.line },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line,
    gap: 12,
  },
  box: { backgroundColor: C.s1, borderRadius: 12, marginHorizontal: 12, overflow: 'hidden' },
  boxLine: { height: StyleSheet.hairlineWidth, backgroundColor: C.line, marginLeft: 14 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, paddingVertical: 8 },
  figs: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 10 },
  button: { height: 52, borderRadius: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: F.semibold, fontSize: 15.5 },
  sw: { width: 42, height: 24, borderRadius: 12, backgroundColor: C.s2, padding: 3, justifyContent: 'center' },
  swKnob: { width: 18, height: 18, borderRadius: 9 },
  check: { borderRadius: 6, borderWidth: 1.5, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  fab: {
    position: 'absolute',
    right: 16,
    width: 58,
    height: 58,
    // A circle.
    borderRadius: 29,
    backgroundColor: C.fg,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  // On one line with the +, 10 from it.
  fabSide: {
    position: 'absolute',
    right: 84,
    bottom: 25,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#26282d',
    borderWidth: 1,
    borderColor: C.line3,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
  },
  field: {
    fontFamily: F.regular,
    fontSize: 16,
    color: C.fg,
    paddingVertical: 10,
    paddingHorizontal: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line2,
  },
  fieldBig: { fontFamily: F.semibold, fontSize: 26, letterSpacing: -0.5 },
  input: {
    height: 50,
    borderRadius: 12,
    backgroundColor: C.s1,
    color: C.fg,
    paddingHorizontal: 14,
    fontFamily: F.regular,
    fontSize: 16,
  },
  sheet: {
    backgroundColor: C.s1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: C.line2,
    maxHeight: '88%',
  },
  grab: { width: 36, height: 4, borderRadius: 2, backgroundColor: C.line2, alignSelf: 'center', marginBottom: 10 },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, minHeight: 44 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 9 },
  tile: { padding: 3 },
  tileIn: { height: 52, borderRadius: 14, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tileText: { fontFamily: F.regular, fontSize: 14.5, color: C.fg, textAlign: 'center' },
  toastWrap: { position: 'absolute', left: 12, right: 12 },
  toast: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: C.s2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.line2,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
