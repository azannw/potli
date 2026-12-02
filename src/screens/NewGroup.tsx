import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { C } from '../theme';
import { Button, Field, Footer, Icon, InputRef, Label, Nav, Screen, T, Tap } from '../ui';
import { createGroup } from '../data';
import type { Props } from '../nav';

export default function NewGroup({ navigation }: Props<'NewGroup'>) {
  const [name, setName] = useState('');
  const [me, setMe] = useState('');
  const [others, setOthers] = useState<string[]>(['', '']);
  const refs = useRef<Array<InputRef | null>>([]);
  const meRef = useRef<InputRef>(null);

  // Two people with one name would be impossible to tell apart on every screen.
  const names = [me, ...others].map((n) => n.trim().toLowerCase()).filter(Boolean);
  const duplicate = new Set(names).size !== names.length;
  const ready = name.trim().length > 0 && me.trim().length > 0 && !duplicate;

  const setOther = (i: number, v: string) => setOthers((o) => o.map((x, j) => (j === i ? v : x)));
  const addOther = () => {
    setOthers((o) => [...o, '']);
    setTimeout(() => refs.current[others.length]?.focus(), 60);
  };
  const removeOther = (i: number) => setOthers((o) => o.filter((_, j) => j !== i));

  // Leaving with something typed asks first; creating the group never does.
  const dirty = useRef(false);
  dirty.current = [name, me, ...others].some((v) => v.trim() !== '');
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (!dirty.current) return;
        e.preventDefault();
        Alert.alert('Discard this group?', 'What you typed is not saved.', [
          { text: 'Keep editing', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              dirty.current = false;
              navigation.dispatch(e.data.action);
            },
          },
        ]);
      }),
    [navigation],
  );

  const create = () => {
    if (!ready) return;
    dirty.current = false;
    const code = createGroup(name, me, others);
    navigation.replace('Invite', { gid: code, fresh: true });
  };

  return (
    <Screen>
      <Nav
        left={{ icon: 'x', a11y: 'Close', onPress: () => navigation.goBack() }}
        title="New group"
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}>
          <Field
            value={name}
            onChangeText={setName}
            placeholder="Group name, for example Flat 4B"
            focusDelay={350}
            maxLength={40}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => meRef.current?.focus()}
            accessibilityLabel="Group name"
          />
          <Field
            ref={meRef}
            value={me}
            onChangeText={setMe}
            placeholder="Your name"
            maxLength={24}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => refs.current[0]?.focus()}
            accessibilityLabel="Your name"
            style={{ marginTop: 6 }}
          />
          <Label style={{ paddingHorizontal: 0, paddingTop: 26 }}>Others</Label>
          {others.map((o, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Field
                ref={(r) => {
                  refs.current[i] = r;
                }}
                value={o}
                onChangeText={(v) => setOther(i, v)}
                placeholder={`Person ${i + 1}`}
                maxLength={24}
                returnKeyType={i < others.length - 1 ? 'next' : 'done'}
                submitBehavior={i < others.length - 1 ? 'submit' : 'blurAndSubmit'}
                onSubmitEditing={() => (i < others.length - 1 ? refs.current[i + 1]?.focus() : undefined)}
                accessibilityLabel={`Person ${i + 1}`}
                style={{ flex: 1 }}
              />
              {others.length > 1 ? (
                <Pressable onPress={() => removeOther(i)} hitSlop={8} accessibilityLabel={`Remove person ${i + 1}`} style={{ padding: 10, marginRight: -10 }}>
                  <Icon name="x" size={18} color={C.fg3} />
                </Pressable>
              ) : null}
            </View>
          ))}
          {others.length < 29 ? (
            <Tap
              onPress={addOther}
              a11y="Add another person"
              scale={0.97}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, marginTop: 6, alignSelf: 'flex-start', paddingRight: 12, borderRadius: 14 }}>
              <Icon name="plus" size={19} color={C.fg2} />
              <T style={{ color: C.fg2 }}>Add another</T>
            </Tap>
          ) : null}
          {duplicate ? (
            <T v="sub" style={{ color: C.warn, marginTop: 10 }}>
              Two people have the same name
            </T>
          ) : null}
        </ScrollView>
        <Footer>
          <Button label="Create group" onPress={create} disabled={!ready} style={{ flex: 1 }} />
        </Footer>
      </KeyboardAvoidingView>
    </Screen>
  );
}
