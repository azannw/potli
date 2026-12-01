import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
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

type NavAction =
  | { label: string; onPress: () => void; strong?: boolean; disabled?: boolean; danger?: boolean }
  | { icon: IconName; onPress: () => void; a11y: string; on?: boolean };

function NavItem({ a }: { a: NavAction }) {
  if ('icon' in a) {
    return (
      <Pressable
        onPress={a.onPress}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={a.a11y}
        style={({ pressed }) => [s.navIcon, pressed && { opacity: 0.5 }]}>
        <Icon name={a.icon} size={22} color={a.on ? C.fg : C.fg2} />
      </Pressable>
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
      <View style={s.navMid} pointerEvents="none">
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
}: {
  tabs: Array<{ key: K; label: string }>;
  value: K;
  onChange: (k: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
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
            hitSlop={{ top: 6, bottom: 2, left: 8, right: 8 }}
            style={({ pressed }) => [s.tab, pressed && !on && { opacity: 0.6 }]}>
            <Text style={[s.tabText, on && s.tabOn]} maxFontSizeMultiplier={1.3}>
              {t.label}
            </Text>
            {on ? <View style={s.tabBar} /> : null}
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
export function Head({ left, right, style }: { left: string; right?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.head, style]}>
      <T v="label" style={{ color: C.fg2, fontFamily: F.medium }} lines={1}>
        {left}
      </T>
      {right ? (
        <T v="label" lines={1}>
          {right}
        </T>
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
export function Figures({ items, style }: { items: Array<{ label: string; value: string }>; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.figs, style]}>
      {items.map((it) => (
        <View key={it.label} style={{ flex: 1, gap: 3, minWidth: 0 }}>
          <T v="label" lines={1}>
            {it.label}
          </T>
          <Text
            style={[TEXT.fig, tnum, { fontSize: it.value.length <= 8 ? 17 : it.value.length <= 11 ? 15 : 13 }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}>
            {it.value}
          </Text>
        </View>
      ))}
    </View>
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
      {action ? <TextAction label={action.label} onPress={action.onPress} style={{ marginTop: 10 }} /> : null}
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

/** The one filled button, for the single main action of a page that has no top-bar action. */
export function Button({
  label,
  onPress,
  disabled,
  quiet,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        s.button,
        quiet ? { backgroundColor: C.s1 } : { backgroundColor: C.fg },
        pressed && { opacity: 0.85 },
        disabled && { opacity: 0.35 },
        style,
      ]}>
      <Text style={[s.buttonText, { color: quiet ? C.fg : C.on }]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </Pressable>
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
export function Fab({ onPress, a11y = 'Add', bottom = 16 }: { onPress: () => void; a11y?: string; bottom?: number }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [s.fab, { bottom }, pressed && { transform: [{ scale: 0.95 }], opacity: 0.9 }]}>
      <Icon name="plus" size={26} color={C.on} stroke={2.2} />
    </Pressable>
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
  right?: { label: string; onPress: () => void };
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
            {right ? <TextAction label={right.label} onPress={right.onPress} muted /> : null}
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
          <Pressable
            key={it.id}
            onPress={() => onPick(it)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[s.tile, { width: `${100 / cols}%` }]}>
            {({ pressed }) => (
              <View style={[s.tileIn, on && { backgroundColor: C.fg }, pressed && !on && { backgroundColor: C.line2 }]}>
                <Text
                  style={[s.tileText, on && { color: C.on, fontFamily: F.medium }]}
                  numberOfLines={2}
                  maxFontSizeMultiplier={1.25}>
                  {it.name}
                </Text>
              </View>
            )}
          </Pressable>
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

// ---------------------------------------------------------------- keypad

export type { Key } from './book/keypad';
import type { Key } from './book/keypad';

function KeyBtn({
  label,
  onPress,
  onLongPress,
  op,
  ok,
  style,
  a11y,
  disabled,
}: {
  label: React.ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
  op?: boolean;
  ok?: boolean;
  style?: StyleProp<ViewStyle>;
  a11y?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [
        s.key,
        ok && { backgroundColor: C.fg },
        pressed && { backgroundColor: ok ? '#c9cacf' : C.line2 },
        disabled && ok && { opacity: 0.35 },
        style,
      ]}>
      {typeof label === 'string' ? (
        <Text
          style={[s.keyText, op && { color: C.fg2, fontSize: 22 }, ok && { color: C.on, fontFamily: F.semibold, fontSize: 17 }]}
          maxFontSizeMultiplier={1.15}>
          {label}
        </Text>
      ) : (
        label
      )}
    </Pressable>
  );
}

/** Digits, . and +/− on the left, backspace, + and a tall Save on the right. */
export function Keypad({
  onKey,
  onSave,
  onSaveLong,
  canSave,
  saveLabel = 'Save',
}: {
  onKey: (k: Key) => void;
  onSave: () => void;
  onSaveLong?: () => void;
  canSave: boolean;
  saveLabel?: string;
}) {
  const insets = useSafeAreaInsets();
  const rows: Key[][] = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['.', '0', '-'],
  ];
  return (
    <View style={[s.keypad, { paddingBottom: Math.max(insets.bottom, 8) + 6 }]}>
      <View style={{ flex: 3, gap: 6 }}>
        {rows.map((r, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 6 }}>
            {r.map((k) => (
              <KeyBtn
                key={k}
                label={k === '-' ? '−' : k}
                op={k === '-'}
                onPress={() => onKey(k)}
                a11y={k === '-' ? 'Minus' : k === '.' ? 'Point' : k}
                style={{ flex: 1 }}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <KeyBtn label={<Icon name="del" size={24} color={C.fg2} />} onPress={() => onKey('del')} a11y="Delete" />
        <KeyBtn label="+" op onPress={() => onKey('+')} a11y="Plus" />
        <KeyBtn
          label={saveLabel}
          ok
          onPress={onSave}
          onLongPress={onSaveLong}
          disabled={!canSave}
          a11y={saveLabel}
          style={{ flex: 1, height: undefined, minHeight: 54 }}
        />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- toast

type ToastMsg = { text: string; action?: { label: string; onPress: () => void } };
let pushToast: ((m: ToastMsg) => void) | null = null;

export function toast(text: string, action?: ToastMsg['action']) {
  pushToast?.({ text, action });
}

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const a = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    pushToast = (m) => {
      setMsg(m);
      a.setValue(0);
      Animated.timing(a, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        Animated.timing(a, { toValue: 0, duration: 160, useNativeDriver: true }).start(({ finished }) => {
          if (finished) setMsg(null);
        });
      }, m.action ? 5000 : 2600);
    };
    return () => {
      pushToast = null;
    };
  }, [a]);

  if (!msg) return null;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        s.toast,
        { top: insets.top + 6, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] },
      ]}>
      <T style={{ flex: 1, fontSize: 15 }} lines={2}>
        {msg.text}
      </T>
      {msg.action ? (
        <TextAction
          label={msg.action.label}
          onPress={() => {
            msg.action?.onPress();
            setMsg(null);
          }}
        />
      ) : null}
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
  | 'note';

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
  eyeOff: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z', 'M4 4l16 16'],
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
  copy: ['M11 9h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z', 'M5 15V6a2 2 0 0 1 2-2h9'],
  trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3'],
  lock: ['M7.5 11V8a4.5 4.5 0 0 1 9 0v3', 'M6.5 11h11A1.5 1.5 0 0 1 19 12.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-6A1.5 1.5 0 0 1 6.5 11z'],
  swap: ['M7 4L4 7l3 3', 'M4 7h13', 'M17 14l3 3-3 3', 'M20 17H7'],
  note: ['M5 7h14', 'M5 12h14', 'M5 17h8'],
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

// ---------------------------------------------------------------- logo: a tally, four strokes and a slash

export function Logo({ size = 36, color = C.fg }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 5v14M10 5v14M14 5v14M18 5v14M3 16.2L21 7.8" stroke={color} strokeWidth={2.1} strokeLinecap="round" />
    </Svg>
  );
}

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
      <View style={{ width: `${w * 100}%`, height: '100%', backgroundColor: over ? C.warn : C.fg2 }} />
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
        <View style={{ position: 'absolute', left: '50%', width: `${Math.max(pct, 1)}%`, height: 4, borderRadius: 2, backgroundColor: C.fg }} />
      ) : value < 0 ? (
        <View style={{ position: 'absolute', right: '50%', width: `${Math.max(pct, 1)}%`, height: 4, borderRadius: 2, backgroundColor: C.fg3 }} />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- styles

export const s = StyleSheet.create({
  nav: { height: 52, flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
  navSide: { minWidth: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  navMid: { flex: 1, alignItems: 'center', minWidth: 0, paddingHorizontal: 4 },
  navIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  navText: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  navLabel: { fontFamily: F.regular, fontSize: 16, color: C.fg2 },
  tabs: {
    flexDirection: 'row',
    gap: 24,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line,
  },
  tab: { paddingTop: 10, paddingBottom: 11 },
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
  button: { height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: F.semibold, fontSize: 16 },
  sw: { width: 42, height: 24, borderRadius: 12, backgroundColor: C.s2, padding: 3, justifyContent: 'center' },
  swKnob: { width: 18, height: 18, borderRadius: 9 },
  check: { borderRadius: 6, borderWidth: 1.5, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  fab: {
    position: 'absolute',
    right: 16,
    width: 56,
    height: 56,
    borderRadius: 17,
    backgroundColor: C.fg,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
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
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 10, minHeight: 32 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 9 },
  tile: { padding: 3 },
  tileIn: { height: 50, borderRadius: 10, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tileText: { fontFamily: F.regular, fontSize: 14.5, color: C.fg, textAlign: 'center' },
  keypad: { flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingTop: 10, backgroundColor: C.bg },
  key: { height: 54, borderRadius: 11, backgroundColor: C.s1, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: F.medium, fontSize: 23, color: C.fg },
  toast: {
    position: 'absolute',
    left: 12,
    right: 12,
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
