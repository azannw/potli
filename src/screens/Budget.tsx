import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { C, F } from '../theme';
import { Big, Button, Empty, Footer, Head, Nav, Row, Screen, T, Track } from '../ui';
import { setBudget, useBook } from '../book/store';
import { budgetView, periodAt, today } from '../book/calc';
import { useFmt, useNames } from '../parts';
import { parseRupees, plain, typingAmount } from '../money';
import type { Props } from '../nav';

export default function Budget({ navigation }: Props<'Budget'>) {
  const book = useBook();
  const names = useNames();
  const { f } = useFmt();
  const now = today();
  const p = periodAt(now, book.settings.monthStart);
  const view = useMemo(() => budgetView(book.budget, book.txns, p, now), [book.budget, book.txns, p.start, now]); // eslint-disable-line react-hooks/exhaustive-deps
  // No budget yet: straight to the amounts, with no "No budget yet" page between.
  const [fresh] = useState(() => !budgetView(book.budget, book.txns, p, now));
  const [editing, setEditing] = useState(fresh);
  const [draft, setDraft] = useState<Record<string, string>>({});

  const cats = book.cats.filter((c) => c.kind === 'expense' && (!c.hidden || book.budget.cats[c.id]));

  const startEdit = () => {
    const d: Record<string, string> = {};
    if (book.budget.total) d.total = plain(book.budget.total).replace(/,/g, '');
    for (const [k, v] of Object.entries(book.budget.cats)) d[k] = plain(v).replace(/,/g, '');
    setDraft(d);
    setEditing(true);
  };

  const finish = () => {
    const read = (k: string) => {
      const raw = (draft[k] ?? '').trim();
      const v = raw === '' ? 0 : parseRupees(raw);
      return v && v > 0 ? v : null;
    };
    setBudget('total', read('total'));
    cats.forEach((c) => setBudget(c.id, read(c.id)));
    // Opened to set a first budget: back to where you came from, which now shows it.
    if (fresh) navigation.goBack();
    else setEditing(false);
  };

  const amountInput = (key: string, label: string) => (
    <TextInput
      value={draft[key] ?? ''}
      onChangeText={(t) => setDraft((d) => ({ ...d, [key]: typingAmount(t) }))}
      placeholder="No limit"
      placeholderTextColor={C.fg3}
      keyboardType="decimal-pad"
      selectionColor={C.fg2}
      cursorColor={C.fg}
      maxFontSizeMultiplier={1.3}
      accessibilityLabel={`${label} budget`}
      style={{
        minWidth: 110,
        textAlign: 'right',
        fontFamily: F.regular,
        fontSize: 16,
        color: C.fg,
        paddingVertical: 4,
        paddingHorizontal: 0,
        borderBottomWidth: 1,
        borderBottomColor: C.line2,
      }}
    />
  );

  return (
    <Screen>
      <Nav
        back={editing ? undefined : () => navigation.goBack()}
        left={editing ? { icon: 'x', a11y: 'Cancel', onPress: () => (fresh ? navigation.goBack() : setEditing(false)) } : undefined}
        title="Budget"
        sub={`${p.label}${p.range ? ` · ${p.range}` : ''}`}
        right={
          editing
            ? []
            : view
              ? [{ icon: 'pen', a11y: 'Edit budget', onPress: startEdit }]
              : []
        }
      />
      {editing ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
            <T v="sub" style={{ paddingHorizontal: 16, paddingBottom: 6, lineHeight: 18 }}>
              Whole month covers all spending.
            </T>
            <Row title="Whole month" right={amountInput('total', 'Whole month')} />
            <Head left="Categories" />
            {cats.map((c, i) => (
              <Row key={c.id} title={c.name} sub={c.hidden ? 'Hidden' : undefined} right={amountInput(c.id, c.name)} last={i === cats.length - 1} />
            ))}
          </ScrollView>
          <Footer>
            <Button label="Save budget" onPress={finish} style={{ flex: 1 }} />
          </Footer>
        </KeyboardAvoidingView>
      ) : !view ? (
        <Empty title="No budget yet" action={{ label: 'Set a budget', onPress: startEdit }} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
          <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
            <T v="label">
              {view.whole ? (view.over > 0 ? 'Over budget by' : 'Left this month') : 'Left in your budgets'}
            </T>
            <Big value={f(view.whole && view.over > 0 ? view.over : view.left)} style={view.whole && view.over > 0 ? { color: C.warn } : undefined} />
            <T v="sub" style={{ marginTop: 4 }}>
              Rs {f(view.spent)} of Rs {f(view.limit)} spent
            </T>
            <Track pct={view.spent / view.limit} over={view.whole ? view.over > 0 : false} height={6} style={{ marginTop: 12 }} />
            {view.daysLeft > 0 ? (
              <T v="sub" style={{ marginTop: 10 }}>
                {view.perDay > 0 && view.daysLeft > 1
                  ? `About Rs ${f(view.perDay)} a day for ${view.daysLeft} days`
                  : `${view.daysLeft} ${view.daysLeft === 1 ? 'day' : 'days'} left`}
              </T>
            ) : null}
          </View>
          {view.lines.length ? <Head left="Categories" style={{ marginTop: 14 }} /> : null}
          {view.lines.map((l, i) => {
            const left = l.limit - l.spent;
            return (
              <View key={l.cat} style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: i === view.lines.length - 1 ? 0 : 0.5, borderBottomColor: C.line }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                  <T lines={1} style={{ flex: 1 }}>
                    {names.cat(l.cat)}
                  </T>
                  <T v="sub" style={{ color: left < 0 ? C.warn : C.fg3, fontSize: 13.5 }}>
                    {left < 0 ? `${f(-left)} over` : `${f(left)} left`}
                  </T>
                </View>
                <Track pct={l.spent / l.limit} over={left < 0} style={{ marginTop: 8 }} />
              </View>
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}
