import React, { useState } from 'react';
import { KeyboardAvoidingView, View } from 'react-native';
import { Bottom, Button, Header, Input, Screen, T } from '../ui';
import { C, F } from '../theme';
import { cleanCode, currentUid, findGroup, prettyCode } from '../data';
import type { Props } from '../nav';

export default function Join({ navigation }: Props<'Join'>) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const code = cleanCode(text).slice(0, 9);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const group = await findGroup(code);
      if (!group) {
        setError('No group has this code');
      } else if (group.memberUids.includes(currentUid())) {
        navigation.replace('Group', { gid: group.id });
      } else {
        navigation.replace('Who', { gid: group.id });
      }
    } catch (e: any) {
      // The rules refuse anything that is not a real code, the same as "no group".
      setError(String(e?.code ?? '').includes('permission-denied') ? 'No group has this code' : 'No internet. Joining needs it once.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Header onBack={() => navigation.goBack()} />
        <View style={{ flex: 1, paddingHorizontal: 20 }}>
          <T v="h1">Join a group</T>
          <Input
            value={prettyCode(code)}
            onChangeText={(t) => {
              setText(t);
              setError(null);
            }}
            placeholder="Code"
            autoFocus
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            maxLength={11}
            returnKeyType="go"
            onSubmitEditing={() => code.length === 9 && join()}
            accessibilityLabel="Group code"
            style={{ marginTop: 24, height: 72, textAlign: 'center', fontSize: 28, letterSpacing: 4, fontFamily: F.medium }}
          />
          {error ? (
            <T v="meta" style={{ marginTop: 12, color: C.danger }}>
              {error}
            </T>
          ) : null}
        </View>
        <Bottom>
          <Button label={busy ? 'Finding the group…' : 'Join'} onPress={join} disabled={code.length !== 9 || busy} />
        </Bottom>
      </KeyboardAvoidingView>
    </Screen>
  );
}
