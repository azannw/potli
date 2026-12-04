// The keys on the Add screen, and the full calculator its calculator key opens.
// The keys have 1 2 3 on top, as on the phone's dialer and a wallet's PIN pad;
// the calculator keeps a calculator's order, 7 8 9 on top. + and − are on the
// keys; × ÷ % and brackets are in the calculator (see book/keypad.ts).
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from './theme';
import { Icon, Nav, Screen } from './ui';
import { tick } from './tick';
import { calcValue, dividesByZero, evalExpr, hasOp, pressCalc, showCalc, showExpr, type CalcKey, type Key } from './book/keypad';
import { plain } from './money';

type Cell = { k: Key | 'done' | 'calc'; label?: string; a11y?: string; op?: boolean };

const DEL: Cell = { k: 'del', a11y: 'Delete. Hold to clear', op: true };
const d = (k: Key): Cell => ({ k, ...(k === '.' ? { a11y: 'Point' } : {}) });

// 16 keys. The total shows as it is typed, so there is no = key; hold delete to clear.
const KEYS: Cell[][] = [
  [d('1'), d('2'), d('3'), DEL],
  [d('4'), d('5'), d('6'), { k: '+', label: '+', a11y: 'Plus', op: true }],
  [d('7'), d('8'), d('9'), { k: '-', label: '−', a11y: 'Minus', op: true }],
  [{ k: 'calc', a11y: 'Calculator', op: true }, d('0'), d('.'), { k: 'done' }],
];

const PAD = 6;
const GAP = 6;

/** Rounded keys with room between them. Save takes the colour of what is being added. */
export function CalcKeys({
  onKey,
  onDone,
  onDoneLong,
  onCalc,
  doneLabel = 'Done',
  doneColor = C.fg,
  canDone = true,
  keyHeight = 64,
}: {
  onKey: (k: Key) => void;
  onDone: () => void;
  onDoneLong?: () => void;
  /** The calculator key: opens the full calculator. */
  onCalc: () => void;
  doneLabel?: string;
  doneColor?: string;
  canDone?: boolean;
  /** The four rows fill the height five keys of this size would take. */
  keyHeight?: number;
}) {
  const total = keyHeight * 5;
  const rowH = (total - PAD * 2 - GAP * 3) / 4;
  return (
    <View style={[k.pad, { height: total }]}>
      {KEYS.map((row, i) => (
        <View key={i} style={k.row}>
          {row.map((c) =>
            c.k === 'done' ? (
              <Pressable
                key="done"
                onPress={onDone}
                onLongPress={onDoneLong}
                delayLongPress={400}
                disabled={!canDone}
                accessibilityRole="button"
                accessibilityLabel={doneLabel}
                accessibilityState={{ disabled: !canDone }}
                style={({ pressed }) => [k.key, { height: rowH, backgroundColor: doneColor }, pressed && k.pressedDone, !canDone && k.off]}>
                <Text style={k.done} maxFontSizeMultiplier={1.2}>
                  {doneLabel}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                key={c.k}
                onPress={() => {
                  tick();
                  if (c.k === 'calc') onCalc();
                  else onKey(c.k as Key);
                }}
                onLongPress={
                  c.k === 'del'
                    ? () => {
                        tick();
                        onKey('ac');
                      }
                    : undefined
                }
                delayLongPress={450}
                accessibilityRole="button"
                accessibilityLabel={c.a11y ?? c.label ?? c.k}
                style={({ pressed }) => [k.key, { height: rowH, backgroundColor: c.op ? (pressed ? C.s2 : C.s1) : pressed ? C.line2 : C.s2 }]}>
                {c.k === 'del' ? (
                  <Icon name="del" size={26} color={C.fg2} />
                ) : c.k === 'calc' ? (
                  <Icon name="calc" size={25} color={C.fg2} />
                ) : (
                  <Text style={[k.digit, c.op && k.op]} maxFontSizeMultiplier={1.2}>
                    {c.label ?? c.k}
                  </Text>
                )}
              </Pressable>
            ),
          )}
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- the amount

/**
 * The amount as it is typed, under the kinds: a muted Rs, the figures light with the
 * signs grey, and the total on the right once there is a sum to work out. Past three
 * lines only its end, where the typing is, stays in view. The line under it takes
 * the colour of what is being added.
 */
/**
 * The blinking line where the next key goes, as in any box you type in. Solid while
 * keys are pressed, then it blinks. Only while the app's own keys are showing.
 */
function useBlink(on: boolean, expr: string) {
  const [lit, setLit] = useState(true);
  useEffect(() => {
    setLit(true);
    if (!on) return;
    const t = setInterval(() => setLit((v) => !v), 530);
    return () => clearInterval(t);
  }, [on, expr]);
  return on && lit;
}

export function AmountLine({ expr, tint, onPress, caret = false }: { expr: string; tint: string; onPress?: () => void; caret?: boolean }) {
  const win = useWindowDimensions();
  const lit = useBlink(caret, expr);
  const bar = caret ? <Text style={[k.caret, { color: lit ? tint : 'transparent' }]}>|</Text> : null;
  const amount = evalExpr(expr) ?? 0;
  const size = expr.length > 22 ? 20 : expr.length > 16 ? 22 : expr.length > 10 ? 25 : 28;
  const full = showExpr(expr);
  // About how many characters fit in three lines on this screen at this text size.
  const keep = Math.max(20, Math.floor((win.width - 72) / (size * 0.6 * Math.min(win.fontScale, 1.15))) * 3 - 2);
  const shown = full.length > keep ? `\u2026${full.slice(-(keep - 1))}` : full;
  const zero = dividesByZero(expr);
  return (
    <Pressable onPress={onPress} accessibilityLabel={`Amount ${full} rupees`} style={[k.amount, { borderBottomColor: tint }]}>
      <View style={k.amountRow}>
        <Text style={k.rs} maxFontSizeMultiplier={1.2}>
          Rs
        </Text>
        <Text
          style={[k.figures, { fontSize: size, lineHeight: Math.round(size * 1.22), color: expr ? C.fg : C.fg3 }]}
          numberOfLines={3}
          maxFontSizeMultiplier={1.15}>
          {/* Nothing typed: the line waits in front of the grey 0. */}
          {!expr ? bar : null}
          {shown.split(/( [+\u2212\u00d7\u00f7] )/).map((part, i) =>
            i % 2 ? (
              <Text key={i} style={k.sign}>
                {part}
              </Text>
            ) : (
              part
            ),
          )}
          {expr ? bar : null}
        </Text>
        <View style={k.flex} />
        {zero ? (
          <Text style={k.zero} maxFontSizeMultiplier={1.15}>
            Cannot divide by 0
          </Text>
        ) : hasOp(expr) && amount !== 0 ? (
          <Text style={[k.total, { color: tint }]} maxFontSizeMultiplier={1.15}>
            = {amount < 0 ? `\u2212${plain(amount)}` : plain(amount)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------- the full calculator

type Big = { k: CalcKey | 'done'; label?: string; a11y?: string; op?: boolean };
const B = {
  div: { k: '/', label: '÷', a11y: 'Divide', op: true },
  times: { k: '*', label: '×', a11y: 'Times', op: true },
  del: { k: 'del', a11y: 'Delete. Hold to clear', op: true },
  minus: { k: '-', label: '−', a11y: 'Minus', op: true },
  plus: { k: '+', label: '+', a11y: 'Plus', op: true },
  eq: { k: '=', label: '=', a11y: 'Equals', op: true },
  pct: { k: '%', label: '%', a11y: 'Percent', op: true },
  br: { k: '()', label: '( )', a11y: 'Brackets', op: true },
  done: { k: 'done' },
} satisfies Record<string, Big>;
const n = (k: CalcKey): Big => ({ k, ...(k === '.' ? { a11y: 'Point' } : {}) });

// Money Manager's 20 keys, 7 8 9 on top, = above Done, Done one key like the rest;
// brackets and % in the places of AC and 00 (hold delete to clear).
const CALC_KEYS: Big[][] = [
  [B.br, B.div, B.times, B.del],
  [n('7'), n('8'), n('9'), B.minus],
  [n('4'), n('5'), n('6'), B.plus],
  [n('1'), n('2'), n('3'), B.eq],
  [B.pct, n('0'), n('.'), B.done],
];

/**
 * The calculator's sum, its answer and its keys, filling what it is given: the
 * calculator screen, or a picture of it in How to use.
 */
export function CalcPad({
  expr,
  setExpr,
  color,
  onDone,
  keysHeight,
}: {
  expr: string;
  setExpr: (f: (e: string) => string) => void;
  color: string;
  onDone: (paisa: number) => void;
  keysHeight: number;
}) {
  const value = calcValue(expr);
  const canUse = value !== null && value > 0;
  const shown = showCalc(expr);
  const size = shown.length > 24 ? 24 : shown.length > 16 ? 30 : 38;

  const key = (c: Big) =>
    c.k === 'done' ? (
      <Pressable
        key="done"
        onPress={() => canUse && onDone(value)}
        disabled={!canUse}
        accessibilityRole="button"
        accessibilityLabel={canUse ? `Done, ${plain(value)}` : 'Done'}
        accessibilityState={{ disabled: !canUse }}
        style={({ pressed }) => [k.key, k.flex, { backgroundColor: color }, pressed && k.pressedDone, !canUse && k.off]}>
        <Text style={k.done} maxFontSizeMultiplier={1.2}>
          Done
        </Text>
      </Pressable>
    ) : (
      <Pressable
        key={c.k}
        onPress={() => {
          tick();
          setExpr((e) => pressCalc(e, c.k as CalcKey));
        }}
        onLongPress={
          c.k === 'del'
            ? () => {
                tick();
                setExpr(() => '');
              }
            : undefined
        }
        delayLongPress={450}
        accessibilityRole="button"
        accessibilityLabel={c.a11y ?? c.label ?? c.k}
        style={({ pressed }) => [k.key, k.flex, { backgroundColor: c.op ? (pressed ? C.s2 : C.s1) : pressed ? C.line2 : C.s2 }]}>
        {c.k === 'del' ? (
          <Icon name="del" size={26} color={C.fg2} />
        ) : (
          <Text style={[k.digit, c.op && k.op, c.k === 'ac' && k.ac]} maxFontSizeMultiplier={1.2}>
            {c.label ?? c.k}
          </Text>
        )}
      </Pressable>
    );

  return (
    <>
      <View style={k.screen}>
        <Text style={[k.sum, { fontSize: size, lineHeight: Math.round(size * 1.25) }]} numberOfLines={3} maxFontSizeMultiplier={1.15}>
          {shown}
        </Text>
        <Text style={k.answer} numberOfLines={1} maxFontSizeMultiplier={1.15}>
          {value === null ? ' ' : `= ${value < 0 ? '−' : ''}${plain(Math.abs(value))}`}
        </Text>
      </View>
      <View style={[k.pad, { height: keysHeight }]}>
        {CALC_KEYS.map((row, i) => (
          <View key={i} style={[k.row, k.flex]}>
            {row.map((c) => key(c))}
          </View>
        ))}
      </View>
    </>
  );
}

/** The calculator screen: what the amount was, with × ÷ % and brackets. Done puts the answer in. */
export function FullCalc({
  open,
  start,
  color,
  onClose,
  onUse,
}: {
  open: boolean;
  /** The amount as typed on the keys ("850+120"). */
  start: string;
  /** The kind's colour, as the Save key. */
  color: string;
  onClose: () => void;
  onUse: (paisa: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [expr, setExpr] = useState(start);
  useEffect(() => {
    if (open) setExpr(start);
  }, [open, start]);

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Screen>
        <Nav left={{ icon: 'x', a11y: 'Close', onPress: onClose }} title="Calculator" />
        {/* The keys take the lower part, as in Money Manager; the sum gets the rest. */}
        <CalcPad expr={expr} setExpr={setExpr} color={color} onDone={onUse} keysHeight={Math.round(height * 0.6)} />
        <View style={{ height: insets.bottom }} />
      </Screen>
    </Modal>
  );
}

const k = StyleSheet.create({
  amount: { marginHorizontal: 16, marginBottom: 12, paddingTop: 6, paddingBottom: 8, minHeight: 50, justifyContent: 'flex-end', borderBottomWidth: 1.5 },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  rs: { fontFamily: F.medium, fontSize: 15, color: C.fg3 },
  figures: { flexShrink: 1, fontFamily: F.regular, letterSpacing: -0.2, fontVariant: ['tabular-nums'] },
  sign: { color: C.fg3 },
  caret: { fontFamily: F.regular },
  zero: { fontFamily: F.regular, fontSize: 13, color: C.warn },
  total: { fontFamily: F.medium, fontSize: 15, fontVariant: ['tabular-nums'] },
  pad: { paddingHorizontal: PAD + 2, paddingVertical: PAD, gap: GAP, backgroundColor: C.bg },
  row: { flexDirection: 'row', gap: GAP },
  flex: { flex: 1 },
  key: { flex: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: F.regular, fontSize: 28, color: C.fg, fontVariant: ['tabular-nums'] },
  op: { color: C.fg2 },
  ac: { fontFamily: F.medium, fontSize: 20, color: C.fg },
  done: { fontFamily: F.semibold, fontSize: 17, color: C.on },
  pressedDone: { opacity: 0.8 },
  off: { opacity: 0.35 },
  // The calculator: the sum on the right, its answer under it, the keys taking the rest.
  screen: { flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end', paddingHorizontal: 20, paddingBottom: 14, gap: 6 },
  sum: { fontFamily: F.regular, color: C.fg, textAlign: 'right', fontVariant: ['tabular-nums'] },
  answer: { fontFamily: F.medium, fontSize: 20, color: C.fg3, fontVariant: ['tabular-nums'] },

});
