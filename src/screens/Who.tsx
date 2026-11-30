import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView } from 'react-native';
import { Card, Header, Row, Screen, T } from '../ui';
import { C } from '../theme';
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
      navigation.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'Group', params: { gid } }] });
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

  return (
    <Screen>
      <Header onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <T v="h1" style={{ paddingHorizontal: 4 }}>
          Which one are you?
        </T>
        <Card style={{ marginTop: 20 }}>
          {(group?.members ?? []).map((m, i, all) => (
            <Row key={m.id} last={i === all.length - 1} onPress={busy ? undefined : () => pick(m)} chevron={!busy && !m.uid}>
              <T v="bodyMedium" style={{ flex: 1, fontSize: 17, color: m.uid ? C.mute : C.fg }}>
                {m.name}
              </T>
              {busy === m.id ? <ActivityIndicator color={C.fg} /> : m.uid ? <T v="meta">joined</T> : null}
            </Row>
          ))}
        </Card>
      </ScrollView>
    </Screen>
  );
}
