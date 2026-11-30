import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Share,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {
  Bottom,
  Button,
  Card,
  Header,
  Icon,
  Input,
  Row,
  Screen,
  T,
} from '../ui';
import { C, F } from '../theme';
import { addMember, currentUid, prettyCode, useGroup } from '../data';
import type { Props } from '../nav';

export default function Invite({ navigation, route }: Props<'Invite'>) {
  const { gid, fresh } = route.params;
  const group = useGroup(gid);
  const [copied, setCopied] = useState(false);
  const [newName, setNewName] = useState('');
  const code = prettyCode(gid);
  const uid = currentUid();
  const members = group?.members ?? [];
  const taken = members.some(
    m => m.name.trim().toLowerCase() === newName.trim().toLowerCase(),
  );
  const full = members.length >= 30; // the most a group can hold (the security rules agree)

  const copy = () => {
    Clipboard.setString(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  const share = () =>
    Share.share({
      message: `Join ${
        group?.name ?? 'our group'
      } on Hisaab with the code ${code}`,
    }).catch(() => {});
  const done = () => navigation.replace('Group', { gid });
  const add = () => {
    if (!group || !newName.trim() || taken || full) return;
    addMember(group, newName);
    setNewName('');
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Header
          onBack={fresh ? undefined : () => navigation.goBack()}
          title={fresh ? undefined : 'Invite'}
          right={
            fresh ? (
              <Pressable
                onPress={done}
                hitSlop={8}
                style={{
                  height: 44,
                  justifyContent: 'center',
                  paddingHorizontal: 14,
                }}
              >
                <T v="bodyMedium" style={{ fontFamily: F.semibold }}>
                  Done
                </T>
              </Pressable>
            ) : null
          }
        />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        >
          {fresh ? (
            <T
              v="h1"
              style={{ paddingHorizontal: 4, paddingTop: 12 }}
              numberOfLines={2}
            >
              {group?.name ?? 'Your group'} is ready
            </T>
          ) : null}

          <Pressable
            onPress={copy}
            accessibilityRole="button"
            accessibilityLabel={
              copied ? 'Code copied' : `Copy the code ${code}`
            }
            style={({ pressed }) => [
              {
                marginTop: fresh ? 24 : 8,
                height: 96,
                borderRadius: 18,
                backgroundColor: pressed ? C.card2 : C.card,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 14,
              },
            ]}
          >
            <T
              v="h1"
              style={{ fontSize: 30, letterSpacing: 4, fontFamily: F.medium }}
            >
              {code}
            </T>
            <Icon
              name={copied ? 'check' : 'copy'}
              size={20}
              color={copied ? C.fg : C.mute}
            />
          </Pressable>

          <T
            v="label"
            style={{ paddingHorizontal: 4, paddingTop: 28, paddingBottom: 8 }}
          >
            People
          </T>
          <Card>
            {members.map(m => (
              <Row key={m.id} last={false} style={{ minHeight: 52 }}>
                <T
                  v="bodyMedium"
                  style={{ flex: 1, color: m.uid ? C.fg : C.mute }}
                  numberOfLines={1}
                >
                  {m.name}
                </T>
                {m.uid === uid ? (
                  <T v="meta">you</T>
                ) : !m.uid ? (
                  <T v="meta">not joined</T>
                ) : null}
              </Row>
            ))}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingVertical: 8,
                display: full ? 'none' : 'flex',
              }}
            >
              <Input
                value={newName}
                onChangeText={setNewName}
                placeholder="Add a person"
                maxLength={24}
                style={{
                  flex: 1,
                  paddingHorizontal: 0,
                  backgroundColor: 'transparent',
                }}
                onSubmitEditing={add}
                returnKeyType="done"
                accessibilityLabel="New person's name"
              />
              {newName.trim() ? (
                <Button
                  label={taken ? 'Already added' : 'Add'}
                  kind="secondary"
                  small
                  onPress={add}
                  disabled={taken}
                  style={{ backgroundColor: C.card2 }}
                />
              ) : null}
            </View>
          </Card>
        </ScrollView>
        <Bottom>
          <Button label="Share code" icon="share" onPress={share} />
        </Bottom>
      </KeyboardAvoidingView>
    </Screen>
  );
}
