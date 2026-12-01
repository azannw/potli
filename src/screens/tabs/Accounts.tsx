import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { C } from '../../theme';
import { Big, Figures, Head, Nav, Row, Screen, T } from '../../ui';
import { setSettings, useBook } from '../../book/store';
import { ACCOUNT_GROUPS } from '../../book/model';
import { balances, netWorth, nextDue, shortDate } from '../../book/calc';
import { useFmt, MINUS } from '../../parts';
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
  const { f, hide } = useFmt();
  return (
    <Row
      title={group.name}
      sub={v > 0 ? 'Owed to you' : v < 0 ? 'You owe' : "You're settled"}
      value={
        <T style={{ color: v === 0 ? C.fg3 : C.fg }}>{hide ? f(v) : v < 0 ? `${MINUS}${f(-v)}` : f(v)}</T>
      }
      onPress={onPress}
      last={last}
    />
  );
}

export default function Accounts({ navigation }: { navigation: NativeStackNavigationProp<Stack, 'Main'> }) {
  const book = useBook();
  const { f, hide } = useFmt();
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
        right={[
          { icon: hide ? 'eyeOff' : 'eye', a11y: hide ? 'Show amounts' : 'Hide amounts', onPress: () => setSettings({ hide: !hide }) },
          { icon: 'plus', a11y: 'New account', onPress: () => navigation.navigate('AccountEdit') },
        ]}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
          <T v="label">Net worth</T>
          <Big value={money(nw.net)} />
        </View>
        <Figures
          items={[
            { label: 'Assets', value: f(nw.assets) },
            { label: 'Liabilities', value: f(nw.debts) },
          ]}
          style={{ paddingBottom: 6 }}
        />
        {ACCOUNT_GROUPS.map((g) => {
          const list = book.accounts.filter((a) => a.group === g.key && (showHidden || !a.hidden));
          if (!list.length && !book.accounts.some((a) => a.group === g.key && (bal[a.id] ?? 0) !== 0)) return null;
          // Hidden accounts are out of the list but not out of the money.
          const sum = book.accounts.filter((a) => a.group === g.key).reduce((s, a) => s + (bal[a.id] ?? 0), 0);
          return (
            <View key={g.key}>
              <Head left={g.name} right={money(sum)} />
              {list.map((a, i) => (
                <Row
                  key={a.id}
                  title={a.name}
                  muted={a.hidden}
                  sub={a.hidden ? 'Hidden' : a.group === 'card' && a.due ? `Due ${shortDate(nextDue(a.due))}` : undefined}
                  value={money(bal[a.id] ?? 0)}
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
              <GroupLine key={g.id} group={g} last={i === groups.length - 1} onPress={() => navigation.navigate('Group', { gid: g.id })} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
