import React from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { C } from '../../theme';
import { Box, Item, Nav, Row, Screen, T } from '../../ui';
import { Group, useGroups } from '../../data';
import { useUidCtx } from '../../uid';
import { useFmt, MINUS } from '../../parts';
import { useMyGroupBalance } from './Accounts';
import type { Stack } from '../../nav';

function GroupRow({ group, onPress, last }: { group: Group; onPress: () => void; last: boolean }) {
  const v = useMyGroupBalance(group);
  const { f, hide } = useFmt();
  const people = `${group.members.length} ${group.members.length === 1 ? 'person' : 'people'}`;
  return (
    <Row
      title={group.name}
      sub={`${people} · ${v > 0 ? 'you get back' : v < 0 ? 'you owe' : "you're settled"}`}
      value={<T style={{ color: v === 0 ? C.fg3 : C.fg }}>{v === 0 ? '0' : hide ? f(v) : v < 0 ? `${MINUS}${f(-v)}` : f(v)}</T>}
      chevron
      onPress={onPress}
      last={last}
    />
  );
}

export default function Groups({ navigation }: { navigation: NativeStackNavigationProp<Stack, 'Main'> }) {
  const { uid, error } = useUidCtx();
  const { groups, loading } = useGroups(uid);

  const right = uid
    ? [
        { label: 'Join', onPress: () => navigation.navigate('Join') },
        { icon: 'plus' as const, a11y: 'New group', onPress: () => navigation.navigate('NewGroup') },
      ]
    : [];

  return (
    <Screen>
      <Nav root title="Groups" right={right} />
      {!uid ? (
        <View style={{ padding: 24, alignItems: 'center', gap: 10 }}>
          {error ? (
            <T style={{ color: C.fg2, textAlign: 'center' }}>{error}</T>
          ) : (
            <ActivityIndicator color={C.fg3} />
          )}
        </View>
      ) : loading ? (
        <View style={{ padding: 24 }}>
          <ActivityIndicator color={C.fg3} />
        </View>
      ) : groups.length === 0 ? (
        <ScrollView contentContainerStyle={{ paddingTop: 8 }}>
          <T v="sub" style={{ paddingHorizontal: 16, paddingBottom: 14, fontSize: 14, lineHeight: 20, color: C.fg2 }}>
            Share costs with flatmates or friends. Everyone in a group sees the same balances.
          </T>
          <Box>
            <Item label="Start a group" strong chevron onPress={() => navigation.navigate('NewGroup')} />
            <Item label="Join with a code" strong chevron onPress={() => navigation.navigate('Join')} />
          </Box>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
          {groups.map((g, i) => (
            <GroupRow key={g.id} group={g} last={i === groups.length - 1} onPress={() => navigation.navigate('Group', { gid: g.id })} />
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}
