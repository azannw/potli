import React, { useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { C, F } from '../theme';
import { Button, Field, Footer, Icon, Label, Nav, Row, Screen, Sheet, T } from '../ui';
import { addMember, currentUid, useGroup } from '../data';
import type { Props } from '../nav';

export default function Invite({ navigation, route }: Props<'Invite'>) {
  const { gid, fresh } = route.params;
  const group = useGroup(gid);
  const [copied, setCopied] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const uid = currentUid();
  const members = group?.members ?? [];
  const parts = [gid.slice(0, 3), gid.slice(3, 6), gid.slice(6, 9)];
  const code = parts.join('-');
  const taken = members.some((m) => m.name.trim().toLowerCase() === newName.trim().toLowerCase());
  const full = members.length >= 30; // the most a group can hold (the security rules agree)

  const copy = () => {
    Clipboard.setString(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const share = () => Share.share({ message: `Join ${group?.name ?? 'our group'} on Potli with the code ${code}` }).catch(() => {});

  const add = () => {
    if (!group || !newName.trim() || taken || full) return;
    addMember(group, newName);
    setNewName('');
    setAdding(false);
  };

  return (
    <Screen>
      <Nav
        back={fresh ? undefined : () => navigation.goBack()}
        title={fresh ? group?.name ?? 'Your group' : 'Invite'}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View
          accessible
          accessibilityLabel={`Group code ${code}`}
          style={{
            marginHorizontal: 16,
            marginTop: 8,
            paddingVertical: 24,
            borderRadius: 18,
            backgroundColor: C.s1,
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 14,
          }}>
          {parts.map((p, i) => (
            <T key={i} style={{ fontFamily: F.semibold, fontSize: 28, lineHeight: 34, letterSpacing: 3, color: C.fg }}>
              {p}
            </T>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10 }}>
          <Button label={copied ? 'Copied' : 'Copy'} icon={copied ? 'ok' : 'copy'} kind="sec" onPress={copy} style={{ flex: 1 }} />
          <Button label="Share" icon="share" onPress={share} style={{ flex: 1 }} />
        </View>
        <Label style={{ paddingTop: 26 }}>People</Label>
        {members.map((m) => (
          <Row
            key={m.id}
            title={m.name}
            muted={!m.uid}
            value={m.uid === uid ? <T v="sub">You</T> : !m.uid ? <T v="sub">Not joined</T> : undefined}
            style={{ minHeight: 50 }}
          />
        ))}
        {!full ? (
          <Row
            title={<T style={{ color: C.fg2 }}>Add a person</T>}
            left={<Icon name="plus" size={18} color={C.fg2} />}
            onPress={() => setAdding(true)}
            last
            style={{ minHeight: 50 }}
          />
        ) : null}
      </ScrollView>
      {fresh ? (
        <Footer>
          <Button label="Open the group" onPress={() => navigation.replace('Group', { gid, name: group?.name })} style={{ flex: 1 }} />
        </Footer>
      ) : null}
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a person" right={{ icon: 'ok', a11y: 'Add', primary: true, disabled: !newName.trim() || taken, onPress: add }} keyboard>
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <Field
            value={newName}
            onChangeText={setNewName}
            placeholder={`Person ${members.length + 1}`}
            maxLength={24}
            focusDelay={350}
            returnKeyType="done"
            onSubmitEditing={add}
            accessibilityLabel="Name"
          />
          {taken && newName.trim() ? (
            <T v="sub" style={{ color: C.warn, marginTop: 6 }}>
              Someone in the group has this name
            </T>
          ) : null}
        </View>
      </Sheet>
    </Screen>
  );
}
