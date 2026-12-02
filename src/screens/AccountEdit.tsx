import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { C, F } from '../theme';
import { Box, Button, Choices, Field, Footer, Input, Item, Label, Nav, s as ui, Screen, Sheet, Switch, T } from '../ui';
import { accountInUse, deleteAccount, saveAccount, useBook } from '../book/store';
import { ACCOUNT_GROUPS, type AccountGroup } from '../book/model';
import { parseSigned, typingSigned } from '../money';
import { balances } from '../book/calc';
import { useFmt } from '../parts';
import type { Props } from '../nav';

const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

export default function AccountEdit({ navigation, route }: Props<'AccountEdit'>) {
  const id = route.params?.id;
  const book = useBook();
  const { f } = useFmt();
  const existing = id ? book.accounts.find((a) => a.id === id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [group, setGroup] = useState<AccountGroup>(existing?.group ?? 'bank');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState<number | undefined>(existing?.due);
  const [hidden, setHidden] = useState(!!existing?.hidden);
  const [sheet, setSheet] = useState<null | 'group' | 'due'>(null);

  const taken = useMemo(
    () => book.accounts.some((a) => a.id !== id && a.name.trim().toLowerCase() === name.trim().toLowerCase()),
    [book.accounts, id, name],
  );
  const parsed = amount.trim() === '' ? 0 : parseSigned(amount);
  const visibleOthers = book.accounts.filter((a) => a.id !== id && !a.hidden).length;
  const canSave = !!name.trim() && !taken && parsed !== null && !(hidden && visibleOthers === 0);
  const isCard = group === 'card';

  const save = () => {
    if (!canSave) return;
    if (existing) {
      saveAccount({ ...existing, name: name.trim(), group, due: isCard ? due : undefined, hidden: hidden || undefined });
    } else {
      saveAccount({ name: name.trim(), group, start: isCard ? -(parsed ?? 0) : parsed ?? 0, ...(isCard && due ? { due } : {}) });
    }
    navigation.goBack();
  };

  const inUse = id ? accountInUse(id) : false;
  const remove = () => {
    if (!id) return;
    const left = balances(book)[id] ?? 0;
    Alert.alert(`Delete ${existing?.name}?`, left !== 0 ? `It holds Rs ${f(left)}, which leaves your net worth.` : 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (deleteAccount(id)) navigation.goBack();
        },
      },
    ]);
  };

  return (
    <Screen>
      <Nav
        left={{ icon: 'x', a11y: 'Close', onPress: () => navigation.goBack() }}
        title={existing ? 'Edit account' : 'New account'}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 32 }}>
          <View style={{ paddingHorizontal: 12, paddingTop: 4, gap: 6 }}>
            {/* A new account's name is focused once the screen has slid up, not during the slide. */}
            <Field
              value={name}
              onChangeText={setName}
              placeholder="Name, for example Meezan or JazzCash"
              maxLength={30}
              focusDelay={existing ? undefined : 350}
              accessibilityLabel="Account name"
              style={[ui.input, { paddingVertical: 0, borderBottomWidth: 0 }]}
            />
            {taken ? (
              <T v="sub" style={{ color: C.warn, paddingHorizontal: 4 }}>
                You already have an account with this name
              </T>
            ) : null}
          </View>
          <Box style={{ marginTop: 14 }}>
            <Item label="Type" value={ACCOUNT_GROUPS.find((g) => g.key === group)?.name} chevron onPress={() => setSheet('group')} />
            {isCard ? <Item label="Bill due on" value={due ? ord(due) : 'Not set'} chevron onPress={() => setSheet('due')} /> : null}
            {existing ? (
              <Item
                label="Hide"
                onPress={() => setHidden(!hidden)}
                sub={hidden && visibleOthers === 0 ? 'Keep at least one account showing' : 'Hidden accounts leave the lists. Their money still counts.'}
                right={<Switch on={hidden} onChange={setHidden} a11y="Hide account" />}
              />
            ) : null}
          </Box>
          {!existing ? (
            <>
              <Label>{isCard ? 'Amount owed on the card now' : 'Balance now'}</Label>
              <View style={{ paddingHorizontal: 12, gap: 6 }}>
                <Input
                  value={amount}
                  onChangeText={(t) => setAmount(isCard ? typingSigned(t).replace('-', '') : typingSigned(t))}
                  placeholder="0"
                  keyboardType="numbers-and-punctuation"
                  accessibilityLabel={isCard ? 'Amount owed' : 'Balance now'}
                />
                {!isCard ? (
                  <T v="sub" style={{ paddingHorizontal: 4 }}>
                    Use a minus if it is below zero.
                  </T>
                ) : null}
              </View>
            </>
          ) : null}
          {existing ? (
            <Box style={{ marginTop: 14 }}>
              <Item
                label="Delete account"
                danger={!inUse}
                disabled={inUse || visibleOthers === 0}
                sub={inUse ? 'It has entries. Hide it instead.' : undefined}
                onPress={inUse ? undefined : remove}
              />
            </Box>
          ) : null}
        </ScrollView>
        <Footer>
          <Button label="Save" onPress={save} disabled={!canSave} style={{ flex: 1 }} />
        </Footer>
      </KeyboardAvoidingView>
      <Sheet open={sheet === 'group'} onClose={() => setSheet(null)} title="Type">
        <Choices
          items={ACCOUNT_GROUPS.map((g) => ({ key: g.key, label: g.name }))}
          value={group}
          onPick={(k) => {
            setGroup(k as AccountGroup);
            setSheet(null);
          }}
        />
      </Sheet>
      <Sheet open={sheet === 'due'} onClose={() => setSheet(null)} title="Bill due on" right={{ label: 'None', onPress: () => (setDue(undefined), setSheet(null)) }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 9, paddingBottom: 4 }}>
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
            const on = d === due;
            return (
              <View key={d} style={{ width: `${100 / 7}%`, padding: 3 }}>
                <Pressable
                  onPress={() => {
                    setDue(d);
                    setSheet(null);
                  }}
                  style={({ pressed }) => [
                    { height: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.fg : C.s2 },
                    pressed && !on && { backgroundColor: C.line2 },
                  ]}>
                  <T style={{ fontSize: 15, color: on ? C.on : C.fg, fontFamily: on ? F.semibold : F.regular }}>{d}</T>
                </Pressable>
              </View>
            );
          })}
        </View>
      </Sheet>
    </Screen>
  );
}
