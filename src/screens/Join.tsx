import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { C, F } from '../theme';
import { Button, Field, Footer, InputRef, Nav, Screen, T } from '../ui';
import { cleanCode, currentUid, findGroup } from '../data';
import type { Props } from '../nav';

/**
 * The code is typed into one hidden field and drawn as nine boxes in three
 * groups. The field never shows text, so nothing can scroll sideways as it fills.
 */
export default function Join({ navigation }: Props<'Join'>) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(true);
  const input = useRef<InputRef>(null);

  const set = (t: string) => {
    setCode(cleanCode(t).slice(0, 9));
    setError(null);
  };

  const join = async () => {
    if (code.length !== 9 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const group = await findGroup(code);
      if (!group) setError('No group has this code');
      else if (group.memberUids.includes(currentUid())) navigation.replace('Group', { gid: group.id, name: group.name });
      else navigation.replace('Who', { gid: group.id });
    } catch (e: any) {
      // The rules refuse anything that is not a real code, the same as "no group".
      setError(String(e?.code ?? '').includes('permission-denied') ? 'No group has this code' : 'No internet. Joining needs it once.');
    } finally {
      setBusy(false);
    }
  };

  const paste = async () => {
    const t = await Clipboard.getString();
    if (t) set(t);
  };

  return (
    <Screen>
      <Nav
        back={() => navigation.goBack()}
        title="Join a group"
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Pressable
          onPress={() => input.current?.focus()}
          accessibilityLabel={`Group code, ${code.length} of 9 typed`}
          style={{ flexDirection: 'row', justifyContent: 'center', gap: 14, paddingTop: 28 }}>
          {[0, 1, 2].map((g) => (
            <View key={g} style={{ flexDirection: 'row', gap: 5 }}>
              {[0, 1, 2].map((k) => {
                const i = g * 3 + k;
                const ch = code[i];
                const active = focused && i === Math.min(code.length, 8) && code.length < 9;
                return (
                  <View
                    key={k}
                    style={{
                      width: 30,
                      height: 44,
                      borderRadius: 8,
                      backgroundColor: C.s1,
                      borderWidth: 1,
                      borderColor: error ? C.warn : active ? C.fg3 : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <T style={{ fontFamily: F.semibold, fontSize: 21, lineHeight: 26 }}>{ch ?? ''}</T>
                  </View>
                );
              })}
            </View>
          ))}
          <Field
            ref={input}
            value={code}
            onChangeText={set}
            focusDelay={350}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            keyboardType="visible-password"
            maxLength={20}
            caretHidden
            contextMenuHidden
            returnKeyType="go"
            onSubmitEditing={join}
            accessibilityLabel="Group code"
            style={{ position: 'absolute', opacity: 0, width: 1, height: 1, left: 0, top: 0 }}
          />
        </Pressable>
        <View style={{ alignItems: 'center', paddingTop: 14, gap: 4 }}>
          {error ? (
            <T v="sub" style={{ color: C.warn }}>
              {error}
            </T>
          ) : null}
          <Button label="Paste" icon="paste" kind="sec" onPress={paste} style={{ marginTop: 6, paddingHorizontal: 22 }} />
        </View>
        <View style={{ flex: 1 }} />
        <Footer>
          <Button label={busy ? 'Finding the group' : 'Join'} onPress={join} disabled={code.length !== 9 || busy} style={{ flex: 1 }} />
        </Footer>
      </KeyboardAvoidingView>
    </Screen>
  );
}
