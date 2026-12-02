// The calculator's keys on the Add screen: Money Manager's keys in Potli's
// colours. × and ÷ come before + and − (see book/keypad.ts); the last key saves.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C, F } from './theme';
import { Icon } from './ui';
import { tick } from './tick';
import type { Key } from './book/keypad';

type Cell = { k: Key | 'done'; label?: string; a11y?: string; op?: boolean };

const GRID: Cell[][] = [
  [
    { k: 'ac', label: 'AC', a11y: 'Clear', op: true },
    { k: '/', label: '÷', a11y: 'Divide', op: true },
    { k: '*', label: '×', a11y: 'Times', op: true },
    { k: 'del', a11y: 'Delete', op: true },
  ],
  [{ k: '7' }, { k: '8' }, { k: '9' }, { k: '-', label: '−', a11y: 'Minus', op: true }],
  [{ k: '4' }, { k: '5' }, { k: '6' }, { k: '+', label: '+', a11y: 'Plus', op: true }],
  [{ k: '1' }, { k: '2' }, { k: '3' }, { k: '=', label: '=', a11y: 'Equals', op: true }],
  [{ k: '00' }, { k: '0' }, { k: '.', a11y: 'Point' }, { k: 'done' }],
];

/**
 * The keys: a flat grid with hairlines, operators a shade darker than digits.
 * The last key (Save) takes the colour of what is being added: red for an
 * expense, blue for income, white for a transfer.
 */
export function CalcKeys({
  onKey,
  onDone,
  onDoneLong,
  doneLabel = 'Done',
  doneColor = C.fg,
  canDone = true,
  keyHeight = 64,
}: {
  onKey: (k: Key) => void;
  onDone: () => void;
  onDoneLong?: () => void;
  doneLabel?: string;
  doneColor?: string;
  canDone?: boolean;
  keyHeight?: number;
}) {
  return (
    <View style={k.grid}>
      {GRID.map((row, i) => (
        <View key={i} style={[k.row, { height: keyHeight }]}>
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
                style={({ pressed }) => [k.cell, { backgroundColor: doneColor }, pressed && { opacity: 0.8 }, !canDone && { opacity: 0.35 }]}>
                <Text style={k.done} maxFontSizeMultiplier={1.2}>
                  {doneLabel}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                key={c.k}
                onPress={() => {
                  tick();
                  onKey(c.k as Key);
                }}
                accessibilityRole="button"
                accessibilityLabel={c.a11y ?? c.label ?? c.k}
                style={({ pressed }) => [k.cell, { backgroundColor: c.op ? (pressed ? C.s1 : C.bg) : pressed ? C.s2 : C.s1 }]}>
                {c.k === 'del' ? (
                  <Icon name="del" size={26} color={C.fg2} />
                ) : (
                  <Text style={[k.digit, c.op && k.op, c.k === 'ac' && k.ac]} maxFontSizeMultiplier={1.2}>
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

const k = StyleSheet.create({
  grid: { gap: StyleSheet.hairlineWidth, backgroundColor: C.line, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  row: { flexDirection: 'row', gap: StyleSheet.hairlineWidth },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: F.regular, fontSize: 28, color: C.fg, fontVariant: ['tabular-nums'] },
  op: { color: C.fg2 },
  ac: { fontFamily: F.medium, fontSize: 20, color: C.fg },
  done: { fontFamily: F.semibold, fontSize: 17, color: C.on },
});
