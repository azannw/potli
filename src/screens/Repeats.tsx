import React, { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { C } from '../theme';
import { Head, Nav, Row, Screen, Sheet, T, TextAction, toast } from '../ui';
import { deleteSaved, stopRepeat, useBook } from '../book/store';
import type { Draft, Repeat } from '../book/model';
import { everyLabel, nextOf, shortDate } from '../book/calc';
import { useFmt, useNames } from '../parts';
import type { Props } from '../nav';

export default function Repeats({ navigation }: Props<'Repeats'>) {
  const book = useBook();
  const names = useNames();
  const { f } = useFmt();
  const [open, setOpen] = useState<Repeat | null>(null);

  const title = (t: Draft) =>
    t.note || (t.kind === 'transfer' ? `${names.account(t.account)} → ${names.account(t.to)}` : names.cat(t.cat));
  const where = (t: Draft) => (t.kind === 'transfer' ? 'Transfer' : `${names.cat(t.cat)} · ${names.account(t.account)}`);

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title="Repeating and saved" />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Head left="Repeating" />
        {book.repeats.length === 0 ? (
          <T v="sub" style={{ padding: 16, lineHeight: 18 }}>
            When you add an entry, tap Repeat to have it added again every day, week, month or year. Rent and bills are good ones.
          </T>
        ) : (
          book.repeats.map((r, i) => (
            <Row
              key={r.id}
              title={title(r.t)}
              sub={`${everyLabel(r.every)} · next ${shortDate(nextOf(r))} · ${where(r.t)}`}
              value={f(r.t.amount)}
              onPress={() => setOpen(r)}
              last={i === book.repeats.length - 1}
            />
          ))
        )}
        <Head left="Saved" style={{ marginTop: 10 }} />
        {book.saved.length === 0 ? (
          <T v="sub" style={{ padding: 16, lineHeight: 18 }}>
            On the Add screen, tap Saved, then "Save this one" to keep an entry you add often.
          </T>
        ) : (
          book.saved.map((s, i) => (
            <Row
              key={s.id}
              title={title(s.t)}
              sub={where(s.t)}
              value={f(s.t.amount)}
              onPress={() => navigation.navigate('Add', { saved: s.id })}
              onLongPress={() =>
                Alert.alert('Remove this saved entry?', 'Entries you already added stay.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Remove', style: 'destructive', onPress: () => deleteSaved(s.id) },
                ])
              }
              last={i === book.saved.length - 1}
            />
          ))
        )}
        {book.saved.length ? (
          <T v="label" style={{ paddingHorizontal: 16, paddingTop: 10 }}>
            Tap to add one now. Long-press to remove it.
          </T>
        ) : null}
      </ScrollView>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? title(open.t) : ''}>
        {open ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 10 }}>
            <T style={{ color: C.fg2, lineHeight: 21 }}>
              {f(open.t.amount)}, {everyLabel(open.every).toLowerCase()} since {shortDate(open.anchor)}. Next on {shortDate(nextOf(open))}.
            </T>
            <TextAction
              label="Stop repeating"
              danger
              onPress={() => {
                stopRepeat(open.id);
                setOpen(null);
                toast('Stopped. Entries already made stay.');
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
