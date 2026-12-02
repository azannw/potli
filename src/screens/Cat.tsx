import React, { useMemo } from 'react';
import { FlatList, View } from 'react-native';
import { Bars, Big, Empty, Figures, Nav, Screen, T } from '../ui';
import { useBook } from '../book/store';
import { counts, inRange, periodAt, shiftPeriod, sortTxns, statAmount } from '../book/calc';
import { TxnRow, useFigureHide, useFmt, useNames } from '../parts';
import type { Props } from '../nav';

export default function Cat({ navigation, route }: Props<'Cat'>) {
  const { cat, kind, start } = route.params;
  const book = useBook();
  const names = useNames();
  const { f } = useFmt();
  const top = useFigureHide();
  const startDay = book.settings.monthStart;
  const p = useMemo(() => periodAt(start, startDay), [start, startDay]);

  const six = useMemo(() => [-5, -4, -3, -2, -1, 0].map((n) => shiftPeriod(p, n, startDay)), [p, startDay]);
  const sums = useMemo(
    () =>
      six.map((q) =>
        book.txns.reduce((s, t) => (t.kind === kind && (t.cat ?? '') === cat && counts(t) && inRange(t, q.start, q.end) ? s + statAmount(t) : s), 0),
      ),
    [six, book.txns, kind, cat],
  );
  const firstUsed = sums.findIndex((v) => v > 0);
  const used = firstUsed < 0 ? [] : sums.slice(firstUsed);
  const avg = used.length ? Math.round(used.reduce((a, b) => a + b, 0) / used.length) : 0;
  const high = Math.max(0, ...sums);

  const list = useMemo(
    () => sortTxns(book.txns.filter((t) => t.kind === kind && (t.cat ?? '') === cat && counts(t) && inRange(t, p.start, p.end))),
    [book.txns, kind, cat, p],
  );

  const header = (
    <View style={{ paddingBottom: 12 }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
        <T v="label">
          {p.label} {p.year}
        </T>
        <Big value={f(sums[5])} />
      </View>
      <Figures
        {...top}
        items={[
          { label: 'Monthly average', value: f(avg) },
          { label: 'Highest', value: f(high) },
          { label: 'Entries', value: String(list.length) },
        ]}
      />
      <Bars items={six.map((q, i) => ({ label: q.label.slice(0, 3), value: sums[i], on: i === 5 }))} />
    </View>
  );

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title={names.cat(cat)} />
      <FlatList
        data={list}
        keyExtractor={(t) => t.id}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => (
          <TxnRow t={item} date showCat={false} last={index === list.length - 1} onPress={() => navigation.navigate('Add', { id: item.id })} />
        )}
        ListEmptyComponent={<Empty title={`Nothing in ${p.label}`} />}
        contentContainerStyle={{ paddingBottom: 32 }}
      />
    </Screen>
  );
}
