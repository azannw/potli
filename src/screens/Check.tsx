import React, { useMemo } from 'react';
import { FlatList, View } from 'react-native';
import { C } from '../theme';
import { Empty, IconBtn, Nav, Screen, T, Tap } from '../ui';
import { dismissCapture, useBook } from '../book/store';
import { sourceName, WHY_LABEL, type Seen } from '../book/capture';
import { plain } from '../money';
import { dayHead } from '../book/calc';
import { useFmt } from '../parts';
import type { Props } from '../nav';

/** Notifications that look like money but need a person: add them as entries, or let them go. */
export default function Check({ navigation }: Props<'Check'>) {
  const book = useBook();
  const { hide } = useFmt();
  const items = useMemo(() => (book.captures ?? []).filter((s) => s.state === 'check').sort((a, b) => b.at - a.at), [book.captures]);

  const amountOf = (s: Seen) => {
    if (!s.amount) return '';
    if (hide) return '•••';
    if (s.currency && s.currency !== 'PKR') return `${s.currency} ${plain(s.amount)}`;
    return plain(s.amount);
  };

  return (
    <Screen>
      <Nav title="To check" back={() => navigation.goBack()} />
      <FlatList
        data={items}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListEmptyComponent={<Empty title="Nothing to check" />}
        renderItem={({ item: s, index }) => {
          const from = sourceName(s.source);
          const meta = [s.why ? WHY_LABEL[s.why] : '', from, s.date ? dayHead(s.date) : ''].filter(Boolean).join(' · ');
          return (
            <Tap
              onPress={() => navigation.navigate('Add', { capture: s.id })}
              a11y={`Add ${s.merchant ?? from ?? 'this'} as an entry`}
              scale={0.99}
              style={{
                flexDirection: 'row',
                gap: 12,
                paddingLeft: 16,
                paddingRight: 8,
                paddingVertical: 12,
                borderBottomWidth: index === items.length - 1 ? 0 : 0.5,
                borderBottomColor: C.line,
              }}
              pressed={{ backgroundColor: C.s1 }}>
              <View style={{ flex: 1, minWidth: 0, gap: 3, paddingTop: 2 }}>
                {/* A note typed for it and kept with Back shows first. */}
                <T lines={1}>{s.draft?.note || s.merchant || from || 'Payment'}</T>
                <T v="sub" lines={1}>
                  {meta}
                </T>
                {s.text ? (
                  <T v="sub" lines={2} style={{ color: C.fg3, marginTop: 2 }}>
                    {s.text}
                  </T>
                ) : null}
              </View>
              <View style={{ alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
                <T
                  lines={1}
                  style={{ paddingRight: 8, paddingTop: 2, color: s.kind === 'income' ? C.income : s.kind === 'expense' ? C.expense : C.fg }}>
                  {amountOf(s)}
                </T>
                <View style={{ flexDirection: 'row', gap: 2 }}>
                  <IconBtn icon="x" a11y="Not a payment" color={C.fg3} onPress={() => dismissCapture(s.id)} />
                  <IconBtn icon="plus" a11y="Add as an entry" onPress={() => navigation.navigate('Add', { capture: s.id })} />
                </View>
              </View>
            </Tap>
          );
        }}
      />
    </Screen>
  );
}
