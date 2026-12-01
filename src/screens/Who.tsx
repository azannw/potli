import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView } from 'react-native';
import { StackActions } from '@react-navigation/native';
import { C } from '../theme';
import { Nav, Row, Screen, T } from '../ui';
import { claimMember, currentUid, useGroup } from '../data';
import type { Member } from '../money';
import type { Props } from '../nav';

export default function Who({ navigation, route }: Props<'Who'>) {
  const { gid } = route.params;
  const group = useGroup(gid);
  const [busy, setBusy] = useState<string | null>(null);
  const uid = currentUid();

  const claim = async (m: Member) => {
    setBusy(m.id);
    try {
      await claimMember(gid, m.id);
      // Main keeps its key, so its tabs keep their scroll and month. Back from the group lands on Groups.
      navigation.dispatch(StackActions.popTo('Main', { tab: 'groups' }));
      navigation.navigate('Group', { gid, name: group?.name });
    } catch {
      setBusy(null);
      Alert.alert('Could not join', 'Check your internet and try again.');
    }
  };

  const pick = (m: Member) => {
    if (m.uid && m.uid !== uid) {
      Alert.alert(`${m.name} already joined`, `Use this phone for ${m.name} instead?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Use this phone', onPress: () => claim(m) },
      ]);
    } else {
      claim(m);
    }
  };

  const list = group?.members ?? [];

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title="Which one are you?" sub={group?.name} />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        {!group ? <ActivityIndicator color={C.fg3} style={{ marginTop: 24 }} /> : null}
        {list.map((m, i) => (
          <Row
            key={m.id}
            title={m.name}
            sub={m.uid ? 'Joined' : undefined}
            onPress={busy ? undefined : () => pick(m)}
            chevron={!busy}
            right={busy === m.id ? <ActivityIndicator color={C.fg} /> : null}
            last={i === list.length - 1}
          />
        ))}
        {group ? (
          <T v="label" style={{ padding: 16 }}>
            Not on the list? Ask someone in the group to add you, then come back.
          </T>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
