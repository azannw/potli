import React, { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { Bottom, Button, Card, Logo, Row, Screen, T } from '../ui';
import { C, F } from '../theme';
import { currentUid, Group, useEntries, useGroups } from '../data';
import { balances, signed } from '../money';
import type { Props } from '../nav';

function GroupRow({ group, last, onPress }: { group: Group; last: boolean; onPress: () => void }) {
  const { entries } = useEntries(group.id);
  const uid = currentUid();
  const me = group.members.find((m) => m.uid === uid);
  const mine = useMemo(() => (me ? balances(group.members, entries)[me.id] ?? 0 : 0), [group, entries, me]);
  return (
    <Row last={last} chevron onPress={onPress} style={{ minHeight: 60 }}>
      <T v="bodyMedium" style={{ flex: 1, fontSize: 17 }} numberOfLines={1}>
        {group.name}
      </T>
      <T v="bodyMedium" style={{ color: mine === 0 ? C.mute : C.fg }}>
        {signed(mine)}
      </T>
    </Row>
  );
}

export default function Home({ navigation }: Props<'Home'>) {
  const { groups, loading } = useGroups(currentUid());

  if (loading) return <Screen />;

  if (groups.length === 0) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 }}>
          <Logo size={120} />
          <T v="h1" style={{ fontSize: 34, lineHeight: 40 }}>
            Hisaab
          </T>
        </View>
        <Bottom>
          <Button label="Start a group" onPress={() => navigation.navigate('NewGroup')} />
          <Button label="Join with a code" kind="secondary" onPress={() => navigation.navigate('Join')} />
        </Bottom>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 24 }}>
        <T v="h1" style={{ fontSize: 32, lineHeight: 38, paddingHorizontal: 4, marginBottom: 20, fontFamily: F.semibold }}>
          Groups
        </T>
        <Card>
          {groups.map((g, i) => (
            <GroupRow key={g.id} group={g} last={i === groups.length - 1} onPress={() => navigation.navigate('Group', { gid: g.id })} />
          ))}
        </Card>
      </ScrollView>
      <Bottom>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="New group" onPress={() => navigation.navigate('NewGroup')} style={{ flex: 1 }} />
          <Button label="Join" kind="secondary" onPress={() => navigation.navigate('Join')} style={{ flex: 1 }} />
        </View>
      </Bottom>
    </Screen>
  );
}
