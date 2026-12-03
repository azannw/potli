import React, { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { C } from '../theme';
import { Empty, Field, Head, Icon, Nav, Screen, Tabs, s as ui } from '../ui';
import { useBook } from '../book/store';
import type { Kind } from '../book/model';
import { sortTxns, statAmount, txnFindable } from '../book/calc';
import { finds, readQuery } from '../book/find';
import { TxnRow, useFmt, useNames } from '../parts';
import type { Props } from '../nav';

const LIMIT = 300;

export default function Search({ navigation }: Props<'Search'>) {
  const book = useBook();
  const names = useNames();
  const { f } = useFmt();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | Kind>('all');

  const found = useMemo(() => {
    const text = q.trim();
    if (!text && kind === 'all') return [];
    // Read once, then checked against every entry.
    const parts = readQuery(text);
    return sortTxns(
      book.txns.filter((t) => (kind === 'all' || (t.kind === kind && !t.adjust)) && finds(parts, txnFindable(t, names))),
    );
  }, [book.txns, q, kind, names]);

  const spent = found.reduce((s, t) => (t.kind === 'expense' && !t.adjust ? s + statAmount(t) : s), 0);
  const earned = found.reduce((s, t) => (t.kind === 'income' && !t.adjust ? s + statAmount(t) : s), 0);
  const shown = found.slice(0, LIMIT);

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title="Search" />
      <View style={{ paddingHorizontal: 12, paddingBottom: 6 }}>
        <View style={{ justifyContent: 'center' }}>
          {/* Focused once the screen has slid in, so the keyboard does not open mid-slide. */}
          <Field
            value={q}
            onChangeText={setQ}
            placeholder="Note, amount, date or time"
            focusDelay={350}
            returnKeyType="search"
            accessibilityLabel="Search entries"
            style={[ui.input, { paddingVertical: 0, borderBottomWidth: 0, paddingLeft: 40 }]}
          />
          <View style={{ position: 'absolute', left: 12 }} pointerEvents="none">
            <Icon name="search" size={19} color={C.fg3} />
          </View>
        </View>
      </View>
      <Tabs
        tabs={[
          { key: 'all', label: 'All' },
          { key: 'expense', label: 'Expenses' },
          { key: 'income', label: 'Income' },
          { key: 'transfer', label: 'Transfers' },
        ]}
        value={kind}
        onChange={setKind}
      />
      <FlatList
        data={shown}
        keyExtractor={(t) => t.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          found.length ? (
            <Head
              left={`${found.length} ${found.length === 1 ? 'entry' : 'entries'}${found.length > LIMIT ? `, newest ${LIMIT} shown` : ''}`}
              right={[spent ? `Expenses ${f(spent)}` : '', earned ? `Income ${f(earned)}` : ''].filter(Boolean).join(' · ')}
            />
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <TxnRow t={item} date last={index === shown.length - 1} onPress={() => navigation.navigate('Add', { id: item.id })} />
        )}
        ListEmptyComponent={q.trim() || kind !== 'all' ? <Empty title="Nothing found" /> : undefined}
        contentContainerStyle={{ paddingBottom: 32 }}
      />
    </Screen>
  );
}
