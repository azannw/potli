import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { Bottom, Button, Card, Header, Icon, IconButton, Input, InputRef, Screen, T } from '../ui';
import { C } from '../theme';
import { createGroup } from '../data';
import type { Props } from '../nav';

export default function NewGroup({ navigation }: Props<'NewGroup'>) {
  const [name, setName] = useState('');
  const [me, setMe] = useState('');
  const [others, setOthers] = useState<string[]>(['', '']);
  const refs = useRef<Array<InputRef | null>>([]);

  // Two people with one name would be impossible to tell apart on every screen.
  const names = [me, ...others].map((n) => n.trim().toLowerCase()).filter(Boolean);
  const duplicate = new Set(names).size !== names.length;
  const ready = name.trim().length > 0 && me.trim().length > 0 && !duplicate;

  const setOther = (i: number, v: string) => setOthers((o) => o.map((x, j) => (j === i ? v : x)));
  const addOther = () => {
    setOthers((o) => [...o, '']);
    setTimeout(() => refs.current[others.length]?.focus(), 50);
  };
  const removeOther = (i: number) => setOthers((o) => o.filter((_, j) => j !== i));

  const create = () => {
    if (!ready) return;
    const code = createGroup(name, me, others);
    navigation.replace('Invite', { gid: code, fresh: true });
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Header title="New group" onBack={() => navigation.goBack()} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 8 }}>
          <Input value={name} onChangeText={setName} placeholder="Group name" autoFocus returnKeyType="next" maxLength={40} accessibilityLabel="Group name" />
          <Input value={me} onChangeText={setMe} placeholder="Your name" returnKeyType="next" maxLength={24} accessibilityLabel="Your name" />

          <Card style={{ paddingHorizontal: 0, marginTop: 16 }}>
            {others.map((o, i) => (
              <View
                key={i}
                style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: C.line, paddingRight: 4 }}>
                <Input
                  ref={(r) => {
                    refs.current[i] = r;
                  }}
                  value={o}
                  onChangeText={(v) => setOther(i, v)}
                  placeholder={`Person ${i + 1}`}
                  maxLength={24}
                  accessibilityLabel={`Person ${i + 1}`}
                  style={{ flex: 1, backgroundColor: 'transparent' }}
                />
                {others.length > 1 ? (
                  <IconButton name="close" label={`Remove person ${i + 1}`} onPress={() => removeOther(i)} color={C.mute} />
                ) : null}
              </View>
            ))}
            <Pressable
              onPress={addOther}
              disabled={others.length >= 29}
              android_ripple={{ color: C.card2 }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 16 }}>
              <Icon name="plus" size={18} />
              <T v="bodyMedium">Add person</T>
            </Pressable>
          </Card>
          {duplicate ? (
            <T v="meta" style={{ paddingHorizontal: 4, color: C.danger }}>
              Two people have the same name
            </T>
          ) : null}
        </ScrollView>
        <Bottom>
          <Button label="Create group" onPress={create} disabled={!ready} />
        </Bottom>
      </KeyboardAvoidingView>
    </Screen>
  );
}
