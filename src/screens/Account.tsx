import React, { useEffect, useMemo, useState } from 'react';
import { SectionList, View } from 'react-native';
import { C } from '../theme';
import { Big, Button, Empty, Field, Head, Line, Nav, Screen, Sheet, T, toast } from '../ui';
import { addTxn, saveAccount, useBook } from '../book/store';
import { effectOn, periodAt, shiftPeriod, sortTxns, today } from '../book/calc';
import { MINUS, TxnRow, useFmt } from '../parts';
import { parseSigned, plain, typingSigned } from '../money';
import type { Txn } from '../book/model';
import type { Props } from '../nav';

export default function Account({ navigation, route }: Props<'Account'>) {
  const { id } = route.params;
  const book = useBook();
  const { f, hide } = useFmt();
  const a = book.accounts.find((x) => x.id === id);
  const [width, setWidth] = useState(0);
  const [adjust, setAdjust] = useState(false);
  const [real, setReal] = useState('');
  const startDay = book.settings.monthStart;
  const now = today();

  useEffect(() => {
    if (!a) navigation.goBack();
  }, [a, navigation]);

  const six = useMemo(() => {
    const cur = periodAt(now, startDay);
    return [-5, -4, -3, -2, -1, 0].map((n) => shiftPeriod(cur, n, startDay));
  }, [now, startDay]);

  // One pass over this account's entries gives the balance, the six month-end
  // points of the line and the month sections, instead of seven passes over every
  // entry in the book plus a month lookup per entry.
  const startBal = a?.start;
  const { bal, line, sections } = useMemo(() => {
    const ends = six.map((q) => q.end);
    let total = startBal ?? 0;
    const points = ends.map(() => total);
    const out: Array<{ key: string; title: string; inSum: number; outSum: number; data: Txn[] }> = [];
    let lo = '';
    let hi = '';
    for (const t of sortTxns(book.txns.filter((x) => x.account === id || x.to === id))) {
      const v = effectOn(t, id);
      total += v;
      for (let i = 0; i < ends.length; i++) if (t.date <= ends[i]) points[i] += v;
      let sec = out[out.length - 1];
      if (!sec || t.date < lo || t.date > hi) {
        const q = periodAt(t.date, startDay);
        lo = q.start;
        hi = q.end;
        if (!sec || sec.key !== q.start) {
          sec = { key: q.start, title: `${q.label} ${q.year}`, inSum: 0, outSum: 0, data: [] };
          out.push(sec);
        }
      }
      if (v > 0) sec.inSum += v;
      else sec.outSum -= v;
      sec.data.push(t);
    }
    return { bal: startBal === undefined ? 0 : total, line: startBal === undefined ? ends.map(() => 0) : points, sections: out };
  }, [book.txns, id, startBal, six, startDay]);

  if (!a) return <Screen />;

  const money = (v: number) => (hide ? f(v) : v < 0 ? `${MINUS}${plain(v)}` : plain(v));
  const isCard = a.group === 'card';

  const saveAdjust = () => {
    const v = parseSigned(real);
    if (v === null) return;
    // A card's number is what you owe on it.
    const target = isCard ? -v : v;
    const diff = target - bal;
    setAdjust(false);
    if (diff === 0) {
      toast('Already matches');
      return;
    }
    if (!book.txns.some((t) => t.account === id || t.to === id)) {
      // Nothing recorded yet: this is the starting balance, not a change to explain.
      saveAccount({ ...a, start: target });
    } else {
      addTxn({ kind: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), date: now, account: id, note: '', adjust: true });
    }
    toast(`${a.name} set to Rs ${money(target)}`);
  };

  const header = (
    <View>
      <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
        <T v="label">{isCard && bal < 0 ? 'Owed on the card' : 'Balance'}</T>
        <Big value={money(Math.abs(bal))} style={bal < 0 ? { color: C.expense } : undefined} />
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 14 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width - 32)}>
        {!hide ? <Line values={line} width={width} height={92} /> : <View style={{ height: 92 }} />}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          {six.map((q) => (
            <T key={q.start} v="label" style={{ fontSize: 11.5 }}>
              {q.label.slice(0, 3)}
            </T>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 6 }}>
        <Button
          label="Transfer"
          icon="xfer"
          kind="sec"
          onPress={() => navigation.navigate('Add', { kind: 'transfer', account: id })}
          style={{ flex: 1 }}
        />
        <Button
          label="Adjust"
          icon="pen"
          kind="sec"
          onPress={() => {
            const now = isCard ? -bal : bal;
            setReal(now !== 0 ? `${now < 0 ? '-' : ''}${plain(Math.abs(now)).replace(/,/g, '')}` : '');
            setAdjust(true);
          }}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title={a.name} right={[{ icon: 'pen', a11y: 'Edit account', onPress: () => navigation.navigate('AccountEdit', { id }) }]} />
      <SectionList
        sections={sections}
        keyExtractor={(t) => t.id}
        ListHeaderComponent={header}
        renderSectionHeader={({ section }) => (
          <Head
            left={section.title}
            right={
              hide || (!section.inSum && !section.outSum) ? undefined : (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {section.inSum ? (
                    <T v="label" lines={1} style={{ color: C.income }}>
                      {plain(section.inSum)}
                    </T>
                  ) : null}
                  {section.outSum ? (
                    <T v="label" lines={1} style={{ color: C.expense }}>
                      {plain(section.outSum)}
                    </T>
                  ) : null}
                </View>
              )
            }
            style={{ backgroundColor: C.bg }}
          />
        )}
        renderItem={({ item, index, section }) => (
          <TxnRow t={item} date accountView={id} last={index === section.data.length - 1} onPress={() => navigation.navigate('Add', { id: item.id })} />
        )}
        ListEmptyComponent={<Empty title="No entries in this account yet" />}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 32 }}
      />
      <Sheet open={adjust} onClose={() => setAdjust(false)} title="Adjust balance" right={{ icon: 'ok', a11y: 'Save', primary: true, onPress: saveAdjust }} keyboard>
        <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 10 }}>
          <T v="sub" style={{ lineHeight: 18 }}>
            {isCard ? 'Type what you owe on the card now.' : `Type what ${a.name} has now, with a minus if below zero.`} The
            difference is saved as an adjustment, not as spending or income.
          </T>
          <Field
            value={real}
            onChangeText={(t) => setReal(typingSigned(t))}
            keyboardType="numbers-and-punctuation"
            focusDelay={350}
            big
            placeholder="0"
            accessibilityLabel={isCard ? 'Amount owed' : 'Real balance'}
            onSubmitEditing={saveAdjust}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
