import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { C, F } from '../theme';
import { Box, Button, Choices, Field, Footer, Item, Nav, Screen, Sheet, T, Tiles, toast } from '../ui';
import type { InputRef } from '../ui';
import { currentUid, removeEntry, saveEntry, useEntry, useGroup } from '../data';
import { isoDay, parseRupees, plain, typingAmount } from '../money';
import { addTxn, deleteTxn, updateTxn, useBook } from '../book/store';
import { rankCats, whenLabel } from '../book/calc';
import { DateSheet } from '../parts';
import type { Props } from '../nav';

export default function Pay({ navigation, route }: Props<'Pay'>) {
  const { gid, id } = route.params;
  const group = useGroup(gid);
  const existing = useEntry(gid, id);
  const book = useBook();
  const uid = currentUid();
  const members = useMemo(() => group?.members ?? [], [group]);
  const me = members.find((m) => m.uid === uid);
  const people = useMemo(
    () => (me ? [me, ...members.filter((m) => m.id !== me.id)] : members).map((m) => ({ id: m.id, name: m.id === me?.id ? 'You' : m.name })),
    [me, members],
  );

  const [from, setFrom] = useState<string | null>(route.params.from ?? null);
  const [to, setTo] = useState<string | null>(route.params.to ?? null);
  const [amountText, setAmountText] = useState(route.params.amount ? plain(route.params.amount).replace(/,/g, '') : '');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(isoDay(new Date()));
  const [loaded, setLoaded] = useState(!id);
  const [sheet, setSheet] = useState<null | 'from' | 'to' | 'date' | 'account' | 'cat'>(null);
  // Also record it in your own accounts (new payments you are part of).
  const [account, setAccount] = useState<string | null>(null);
  const expenseCats = useMemo(() => rankCats(book.cats.filter((c) => c.kind === 'expense' && !c.hidden), book.txns), [book]);
  const [cat, setCat] = useState<string | undefined>(undefined);
  const saving = useRef(false);
  // The entry in your own accounts made from this payment, if any.
  const mine = id ? book.txns.find((t) => t.pay?.gid === gid && t.pay.eid === id) : undefined;

  useEffect(() => {
    if (loaded || !existing || existing.type !== 'payment') return;
    setFrom(existing.from);
    setTo(existing.to);
    setAmountText(plain(existing.amount).replace(/,/g, ''));
    setNote(existing.note ?? '');
    setDate(existing.date);
    setLoaded(true);
  }, [existing, loaded]);

  const total = parseRupees(amountText) ?? 0;
  const amountRef = useRef<InputRef>(null);
  const name = (mid: string | null) => people.find((p) => p.id === mid)?.name ?? 'Choose';
  const iPay = !!me && from === me.id;
  const iGet = !!me && to === me.id;
  const involved = !id && (iPay || iGet);
  const catId = cat ?? expenseCats[0]?.id;

  // One person cannot pay themselves: picking someone on one side clears them from the other.
  const pick = (side: 'from' | 'to', mid: string) => {
    if (side === 'from') {
      setFrom(mid);
      if (to === mid) setTo(null);
    } else {
      setTo(mid);
      if (from === mid) setFrom(null);
    }
    setSheet(null);
  };

  // Save always answers: it saves, or it says what is missing and goes there.
  const save = () => {
    if (!loaded || saving.current) return;
    if (total <= 0) {
      toast('Enter the amount');
      amountRef.current?.focus();
      return;
    }
    if (!from) return setSheet('from');
    if (!to) return setSheet('to');
    saving.current = true;
    const eid = saveEntry(gid, { type: 'payment', amount: total, from, to, note, date }, id);
    // Already in your accounts: keep that entry in step.
    if (mine && (mine.amount !== total || mine.date !== date)) updateTxn({ ...mine, amount: total, date });
    if (involved && account && group) {
      if (iGet) {
        // Money coming back to you: your account goes up, but it is not income.
        addTxn({ kind: 'income', amount: total, date, account, note: `${name(from)} paid back, ${group.name}`, adjust: true, pay: { gid, eid, group: group.name } });
      } else {
        // Paying your part of what someone else bought: that is your spending.
        addTxn({ kind: 'expense', amount: total, date, account, cat: catId, note: `Paid ${name(to)}, ${group.name}`, pay: { gid, eid, group: group.name } });
      }
      toast('Also added to your accounts');
    }
    navigation.goBack();
  };

  const remove = () =>
    Alert.alert('Delete this payment?', mine ? 'Balances go back to how they were before it. The entry in your accounts is deleted too.' : 'Balances go back to how they were before it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (id) removeEntry(gid, id);
          if (mine) deleteTxn(mine.id);
          navigation.goBack();
        },
      },
    ]);

  const accountName = account ? book.accounts.find((a) => a.id === account)?.name ?? 'Not added' : 'Not added';
  const accountLabel = iGet ? 'Into your account' : 'From your account';

  return (
    <Screen>
      <Nav
        left={{ icon: 'x', a11y: 'Close', onPress: () => navigation.goBack() }}
        title={id ? 'Edit payment' : 'New payment'}
        sub={group?.name}
        right={id ? [{ icon: 'trash' as const, a11y: 'Delete payment', onPress: remove }] : []}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingHorizontal: 16, paddingTop: 10 }}>
            <T style={{ fontFamily: F.medium, fontSize: 19, color: C.fg3 }}>Rs</T>
            <Field
              ref={amountRef}
              value={amountText}
              onChangeText={(t) => setAmountText(typingAmount(t))}
              placeholder="0"
              keyboardType="decimal-pad"
              focusDelay={!id && !route.params.amount ? 350 : undefined}
              maxFontSizeMultiplier={1.15}
              accessibilityLabel="Amount in rupees"
              style={{ flex: 1, fontFamily: F.semibold, fontSize: 40, letterSpacing: -1, padding: 0, paddingVertical: 0, borderBottomWidth: 0 }}
            />
          </View>
          <Box style={{ marginTop: 14 }}>
            <Item label="From" value={name(from)} chevron onPress={() => setSheet('from')} />
            <Item label="To" value={name(to)} chevron onPress={() => setSheet('to')} />
            <Item label="Date" value={whenLabel(date, existing?.createdAt ?? (id ? undefined : Date.now()))} chevron onPress={() => setSheet('date')} />
          </Box>
          <View style={{ paddingHorizontal: 16, paddingTop: 14 }}>
            <Field value={note} onChangeText={setNote} placeholder="Note" maxLength={200} accessibilityLabel="Note" />
          </View>
          {involved ? (
            <>
              <Box style={{ marginTop: 18 }}>
                <Item label={accountLabel} value={accountName} chevron onPress={() => setSheet('account')} />
                {account && iPay ? (
                  <Item label="Category" value={book.cats.find((c) => c.id === catId)?.name ?? 'Other'} chevron onPress={() => setSheet('cat')} />
                ) : null}
              </Box>
              <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 8, lineHeight: 18 }}>
                {iGet ? 'Not counted as income.' : 'Counted as your spending.'}
              </T>
            </>
          ) : null}
        </ScrollView>
        <Footer>
          <Button label="Save" onPress={save} disabled={!loaded} style={{ flex: 1 }} />
        </Footer>
      </KeyboardAvoidingView>
      <Sheet open={sheet === 'from' || sheet === 'to'} onClose={() => setSheet(null)} title={sheet === 'to' ? 'To' : 'From'}>
        <ScrollView style={{ maxHeight: 440 }}>
          <Choices
            items={people.map((p) => ({ key: p.id, label: p.name }))}
            value={(sheet === 'to' ? to : from) ?? undefined}
            onPick={(k) => pick(sheet === 'to' ? 'to' : 'from', k)}
          />
        </ScrollView>
      </Sheet>
      <Sheet open={sheet === 'account'} onClose={() => setSheet(null)} title={accountLabel}>
        <ScrollView style={{ maxHeight: 440 }}>
          <Choices
            items={[{ key: '', label: 'Not added' }, ...book.accounts.filter((a) => !a.hidden).map((a) => ({ key: a.id, label: a.name }))]}
            value={account ?? ''}
            onPick={(k) => {
              setAccount(k || null);
              setSheet(null);
            }}
          />
        </ScrollView>
      </Sheet>
      <Sheet open={sheet === 'cat'} onClose={() => setSheet(null)} title="Category">
        <Tiles
          items={expenseCats}
          value={catId}
          onPick={(c) => {
            setCat(c.id);
            setSheet(null);
          }}
        />
      </Sheet>
      <DateSheet
        open={sheet === 'date'}
        value={date}
        onClose={() => setSheet(null)}
        onPick={(d) => {
          setDate(d);
          setSheet(null);
        }}
      />
    </Screen>
  );
}
