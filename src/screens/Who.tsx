import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView } from 'react-native';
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
      navigation.reset({ index: 1, routes: [{ name: 'Main', params: { tab: 'groups' } }, { name: 'Group', params: { gid } }] });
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
            sub={m.uid ? 'Joined on another phone. Tap if this is you.' : undefined}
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
