import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { C } from '../../theme';
import { Figures, Head, Nav, Row, Screen, T } from '../../ui';
import { useBook } from '../../book/store';
import { ACCOUNT_GROUPS } from '../../book/model';
import { balances, netWorth, nextDue, shortDate } from '../../book/calc';
import { useFigureHide, useFmt } from '../../parts';
import { currentUid, Group, useEntries, useGroups } from '../../data';
import { balances as groupBalances } from '../../money';
import { useUidCtx } from '../../uid';
import type { Stack } from '../../nav';

/** Your balance in one group: plus = they owe you, minus = you owe. */
export function useMyGroupBalance(group: Group): number {
  const { entries } = useEntries(group.id);
  const uid = currentUid();
  const me = group.members.find((m) => m.uid === uid);
  return useMemo(() => (me ? groupBalances(group.members, entries)[me.id] ?? 0 : 0), [group, entries, me]);
}

function GroupLine({ group, onPress, last }: { group: Group; onPress: () => void; last: boolean }) {
  const v = useMyGroupBalance(group);
  const { r } = useFmt();
  return (
    <Row
      title={group.name}
      sub={v > 0 ? 'You get back' : v < 0 ? 'You owe' : 'Settled up'}
      value={
        <T style={{ color: v === 0 ? C.fg3 : v > 0 ? C.income : C.expense }}>{r(Math.abs(v))}</T>
      }
      onPress={onPress}
      last={last}
    />
  );
}

export default function Accounts({ navigation }: { navigation: NativeStackNavigationProp<Stack, 'Main'> }) {
  const book = useBook();
  const { f, r } = useFmt();
  const top = useFigureHide();
  const { uid } = useUidCtx();
  const { groups } = useGroups(uid);
  const [showHidden, setShowHidden] = useState(false);
  const bal = useMemo(() => balances(book), [book]);
  const nw = useMemo(() => netWorth(book.accounts, bal), [book.accounts, bal]);
  const hiddenCount = book.accounts.filter((a) => a.hidden).length;
  const money = f;

  return (
    <Screen>
      <Nav
        root
        title="Accounts"
        right={[{ icon: 'plus', a11y: 'New account', onPress: () => navigation.navigate('AccountEdit') }]}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        {/* One row of three, as Money Manager has it: what you have, what you owe, and the two together. */}
        <Figures
          {...top}
          items={[
            { label: 'Assets', value: f(nw.assets), color: C.income },
            { label: 'Liabilities', value: f(nw.debts), color: C.expense },
            // Red when below zero: the colour says it, so no minus sign.
            { label: 'Total', value: money(Math.abs(nw.net)), color: nw.net < 0 ? C.expense : undefined },
          ]}
          style={{ borderBottomWidth: 1, borderBottomColor: C.line3, marginBottom: 6 }}
        />
        {ACCOUNT_GROUPS.map((g) => {
          const list = book.accounts.filter((a) => a.group === g.key && (showHidden || !a.hidden));
          if (!list.length && !book.accounts.some((a) => a.group === g.key && (bal[a.id] ?? 0) !== 0)) return null;
          // Hidden accounts are out of the list but not out of the money.
          const inGroup = book.accounts.filter((a) => a.group === g.key);
          const sum = inGroup.reduce((s, a) => s + (bal[a.id] ?? 0), 0);
          return (
            <View key={g.key}>
              <Head
                left={g.name}
                right={
                  inGroup.length < 2 ? undefined : sum < 0 ? (
                    <T v="label" lines={1} style={{ color: C.expense }}>
                      {r(Math.abs(sum))}
                    </T>
                  ) : (
                    r(sum)
                  )
                }
              />
              {list.map((a, i) => (
                <Row
                  key={a.id}
                  title={a.name}
                  muted={a.hidden}
                  sub={a.hidden ? 'Hidden' : a.group === 'card' && a.due ? `Due ${shortDate(nextDue(a.due))}` : undefined}
                  value={
                    (bal[a.id] ?? 0) < 0 && !a.hidden ? (
                      <T lines={1} style={{ color: C.expense }}>
                        {r(Math.abs(bal[a.id] ?? 0))}
                      </T>
                    ) : (
                      r(bal[a.id] ?? 0)
                    )
                  }
                  onPress={() => navigation.navigate('Account', { id: a.id })}
                  last={i === list.length - 1}
                />
              ))}
            </View>
          );
        })}
        {hiddenCount ? (
          <Row
            title={showHidden ? 'Hide them again' : `Show hidden accounts (${hiddenCount})`}
            muted
            onPress={() => setShowHidden(!showHidden)}
            last
          />
        ) : null}
        {groups.length ? (
          <View style={{ marginTop: 6 }}>
            <Head left="In groups" right="Not in net worth" />
            {groups.map((g, i) => (
              <GroupLine key={g.id} group={g} last={i === groups.length - 1} onPress={() => navigation.navigate('Group', { gid: g.id, name: g.name })} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
