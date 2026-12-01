import React, { useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { C, F } from '../theme';
import { Field, Icon, Label, Nav, Row, Screen, Sheet, T, TextAction } from '../ui';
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

  const share = () => Share.share({ message: `Join ${group?.name ?? 'our group'} on Hisaab with the code ${code}` }).catch(() => {});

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
        right={fresh ? [{ label: 'Done', strong: true, onPress: () => navigation.replace('Group', { gid }) }] : []}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 8, fontSize: 14, lineHeight: 20, color: C.fg2 }}>
          {fresh ? 'The group is ready. ' : ''}People join with this code and pick their name.
        </T>
        <Pressable
          onPress={copy}
          accessibilityRole="button"
          accessibilityLabel={copied ? 'Code copied' : `Copy the code ${code}`}
          style={({ pressed }) => [
            {
              marginHorizontal: 12,
              marginTop: 16,
              paddingVertical: 22,
              borderRadius: 14,
              backgroundColor: pressed ? C.s2 : C.s1,
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 14,
            },
          ]}>
          {parts.map((p, i) => (
            <T key={i} style={{ fontFamily: F.semibold, fontSize: 28, lineHeight: 34, letterSpacing: 3, color: C.fg }}>
              {p}
            </T>
          ))}
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 24, paddingHorizontal: 16, paddingTop: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name={copied ? 'ok' : 'copy'} size={17} color={C.fg2} />
            <TextAction label={copied ? 'Copied' : 'Copy'} onPress={copy} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="share" size={17} color={C.fg2} />
            <TextAction label="Share" onPress={share} />
          </View>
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
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a person" right={{ label: 'Add', onPress: add }} keyboard>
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
