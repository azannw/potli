import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { C, F } from '../theme';
import {
  Box,
  Choices,
  Field,
  Icon,
  InputRef,
  Item,
  Keypad,
  Nav,
  Row,
  Screen,
  Sheet,
  T,
  Tabs,
  TextAction,
  Tiles,
  toast,
} from '../ui';
import {
  addRepeat,
  addSaved,
  addTxn,
  deleteSaved,
  deleteTxn,
  restoreTxn,
  stopRepeat,
  updateTxn,
  useBook,
  MAX_PAISA,
} from '../book/store';
import type { Category, Draft, Every, Kind, Txn } from '../book/model';
import { EVERY } from '../book/model';
import { balances, everyLabel, nextOf, periodAt, rankCats, shortDate, today } from '../book/calc';
import { DateSheet, namesOf, parseTyped, PeopleRows, useFmt } from '../parts';
import { computeSplit, plain } from '../money';
import { currentUid, Group, patchEntry, removeEntry, saveEntry, useEntryState, useGroups } from '../data';
import type { Props } from '../nav';

import { evalExpr, pressKey, showExpr } from '../book/keypad';

const toExpr = (paisa: number) => plain(paisa).replace(/,/g, '');

// ---------------------------------------------------------------- split state

interface SplitState {
  gid: string;
  mode: 'equal' | 'exact';
  chosen: string[];
  typed: Record<string, string>;
}

let lastGroup: string | null = null;

// ---------------------------------------------------------------- screen

export default function Add({ navigation, route }: Props<'Add'>) {
  const params = route.params ?? {};
  const book = useBook();
  const names = useMemo(() => namesOf(book), [book]);
  const { f } = useFmt();
  const existing: Txn | undefined = useMemo(
    () => (params.id ? book.txns.find((t) => t.id === params.id) : undefined),
    [book.txns, params.id],
  );
  const editing = !!params.id;
  const now = today();

  const visibleAccounts = useMemo(() => book.accounts.filter((a) => !a.hidden), [book.accounts]);
  const firstAccount = visibleAccounts[0]?.id ?? book.accounts[0]?.id ?? '';
  const valid = (id?: string) => !!id && book.accounts.some((a) => a.id === id && !a.hidden);
  const validCat = (id: string | undefined, k: Kind) => !!id && book.cats.some((c) => c.id === id && c.kind === k && !c.hidden);
  // Ranking reads every entry: once per kind until the book changes, not on every key press.
  const ranked = useMemo(() => {
    const done = new Map<'expense' | 'income', Category[]>();
    return (k: 'expense' | 'income') => {
      let r = done.get(k);
      if (!r) {
        r = rankCats(book.cats.filter((c) => c.kind === k && !c.hidden), book.txns, now);
        done.set(k, r);
      }
      return r;
    };
  }, [book.cats, book.txns, now]);

  const defaultsFor = (k: Kind) => {
    const last = book.settings.last;
    if (k === 'transfer') {
      const from = valid(params.account) ? params.account! : valid(last.transfer?.account) ? last.transfer!.account : firstAccount;
      const other = visibleAccounts.find((a) => a.id !== from)?.id;
      const to = valid(last.transfer?.to) && last.transfer!.to !== from ? last.transfer!.to : other;
      return { account: from, to, cat: undefined as string | undefined };
    }
    const l = last[k];
    const account = valid(params.account) ? params.account! : valid(l?.account) ? l!.account : firstAccount;
    const cat = validCat(l?.cat, k) ? l!.cat : ranked(k)[0]?.id;
    return { account, to: undefined as string | undefined, cat };
  };

  const saved = params.saved ? book.saved.find((s) => s.id === params.saved) : undefined;
  const startKind: Kind = existing?.kind ?? saved?.t.kind ?? params.kind ?? 'expense';
  const start = defaultsFor(startKind);

  const [kind, setKind] = useState<Kind>(startKind);
  const [expr, setExpr] = useState(existing ? toExpr(existing.amount) : saved ? toExpr(saved.t.amount) : '');
  const [note, setNote] = useState(existing?.note ?? saved?.t.note ?? '');
  const savedCat = saved && validCat(saved.t.cat, startKind) ? saved.t.cat : undefined;
  const savedAccount = saved && valid(saved.t.account) ? saved.t.account : undefined;
  const savedTo = saved && valid(saved.t.to) && saved.t.to !== (savedAccount ?? start.account) ? saved.t.to : undefined;
  // An entry being edited keeps exactly what it has, even no category.
  const [cat, setCat] = useState<string | undefined>(existing ? existing.cat : savedCat ?? start.cat);
  const [account, setAccount] = useState<string>(existing?.account ?? savedAccount ?? start.account);
  const [to, setTo] = useState<string | undefined>(existing ? existing.to : savedTo ?? start.to);
  const [date, setDate] = useState(existing?.date ?? params.date ?? now);
  const [every, setEvery] = useState<Every | null>(null);
  const [split, setSplit] = useState<SplitState | null>(null);
  const [sheet, setSheet] = useState<null | 'cat' | 'from' | 'to' | 'date' | 'repeat' | 'saved'>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const noteRef = useRef<InputRef>(null);

  // Groups, for Split. Only listens while signed in (always, after the first start online).
  const uid = currentUid();
  const { groups } = useGroups(uid || null);
  const splitGroup: Group | undefined = split ? groups.find((g) => g.id === split.gid) : undefined;
  const linked = existing?.split;
  const { entry: linkedEntry, state: linkState } = useEntryState(linked?.gid ?? '_', linked?.eid);
  const [splitLoaded, setSplitLoaded] = useState(!linked);
  // True only after "Don't split": the one way a saved split is taken out of its group.
  const [unsplit, setUnsplit] = useState(false);
  // The sum as shown: past three lines only its end, where the typing is, stays in view.
  const exprSize = expr.length > 22 ? 24 : expr.length > 16 ? 28 : expr.length > 10 ? 36 : 46;
  const exprFull = showExpr(expr);
  // About how many characters fit in three lines on this screen at this text size.
  const win = useWindowDimensions();
  const keep = Math.max(20, Math.floor((win.width - 72) / (exprSize * 0.6 * Math.min(win.fontScale, 1.15))) * 3 - 2);
  const exprShown = exprFull.length > keep ? `\u2026${exprFull.slice(-(keep - 1))}` : exprFull;
  const saving = useRef(false);
  const dirtyRef = useRef(false);

  // Editing a split: start from the group's copy of the expense.
  useEffect(() => {
    if (splitLoaded || !linked || !linkedEntry || linkedEntry.type !== 'expense') return;
    const typed: Record<string, string> = {};
    Object.entries(linkedEntry.owed).forEach(([k, v]) => (typed[k] = v ? plain(v) : ''));
    setSplit({
      gid: linked.gid,
      mode: linkedEntry.mode,
      chosen: Object.keys(linkedEntry.owed).filter((k) => linkedEntry.mode === 'exact' || linkedEntry.owed[k] > 0),
      typed,
    });
    setSplitLoaded(true);
  }, [linked, linkedEntry, splitLoaded]);

  useEffect(() => {
    return navigation.addListener('beforeRemove', (e) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      Alert.alert('Discard this entry?', 'What you typed is not saved.', [
        { text: 'Keep editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            dirtyRef.current = false;
            navigation.dispatch(e.data.action);
          },
        },
      ]);
    });
  }, [navigation]);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      noteRef.current?.blur();
      setTyping(false);
    });
    return () => sub.remove();
  }, []);

  const amount = evalExpr(expr) ?? 0;
  const hasOp = /\d[+-]\d/.test(expr);

  // ---- split maths
  const me = splitGroup?.members.find((m) => m.uid === uid);
  const parsed = split ? parseTyped(split.chosen, split.typed) : { values: {}, ok: true };
  const splitResult = split && splitGroup ? computeSplit(amount, split.mode, split.chosen, parsed.values) : null;
  const myShare = splitResult?.ok && me ? splitResult.owed[me.id] ?? 0 : 0;
  const splitOk = !split || (!!splitGroup && !!me && !!splitResult?.ok && parsed.ok);

  const tooBig = amount > MAX_PAISA;
  // A split whose group copy cannot be read (left the group, restored on a new phone,
  // offline) keeps its link and share as they are.
  const splitUnavailable = !!linked && linkState === 'missing' && !splitLoaded;
  const canSave =
    amount > 0 &&
    !tooBig &&
    !!account &&
    (kind !== 'transfer' || (!!to && to !== account)) &&
    (kind !== 'expense' || splitOk) &&
    (!linked || linkState !== 'loading');
  // Kind stays fixed for splits and balance adjustments.
  const kindLocked = !!split || !!linked || !!existing?.adjust;

  const switchKind = (k: Kind) => {
    if (k === kind || kindLocked) return;
    const d = defaultsFor(k);
    setKind(k);
    if (k === 'transfer') {
      setTo(d.to && d.to !== account ? d.to : visibleAccounts.find((a) => a.id !== account)?.id);
    } else {
      setCat(d.cat);
      if (kind === 'transfer') setAccount(d.account);
    }
    if (k !== 'expense') setSplit(null);
  };

  const draft = (): Draft => ({
    kind,
    amount,
    account,
    note: note.trim(),
    ...(kind === 'transfer' ? { to } : { cat }),
  });

  /** Saves; returns true if it worked. */
  const commit = (): boolean => {
    if (!canSave || saving.current) return false;
    saving.current = true;
    setTimeout(() => (saving.current = false), 600);
    const base: Omit<Txn, 'id' | 'created'> = {
      kind,
      amount,
      date,
      account,
      note: note.trim(),
      ...(kind === 'transfer' ? { to } : { cat }),
    };
    if (kind === 'expense' && split && splitGroup && me && splitResult?.ok) {
      const title = (note.trim() || names.cat(cat)).slice(0, 60);
      const eid = saveEntry(
        split.gid,
        {
          type: 'expense',
          title,
          amount,
          paidBy: me.id,
          mode: split.mode,
          values: split.mode === 'exact' ? splitResult.owed : {},
          owed: splitResult.owed,
          note: '',
          date,
        },
        linked && linked.gid === split.gid ? linked.eid : undefined,
      );
      // Moved to another group: take it out of the old one.
      if (linked && linked.gid !== split.gid) removeEntry(linked.gid, linked.eid);
      base.split = { gid: split.gid, eid, group: splitGroup.name, share: myShare };
      lastGroup = split.gid;
    } else if (linked && unsplit) {
      removeEntry(linked.gid, linked.eid);
    } else if (linked) {
      base.split = { ...linked, share: Math.min(linked.share, amount) };
    }
    if (existing?.pay && (existing.amount !== amount || existing.date !== date)) {
      patchEntry(existing.pay.gid, existing.pay.eid, { amount, date });
    }
    if (existing) {
      const next: Txn = { ...existing, ...base };
      if (!base.split) delete next.split;
      if (next.kind === 'transfer') delete next.cat;
      else delete next.to;
      updateTxn(next);
    } else {
      let repeat: string | undefined;
      if (every && !split) repeat = addRepeat({ every, anchor: date, done: 1, t: draft() }).id;
      addTxn({ ...base, ...(repeat ? { repeat } : {}) });
    }
    return true;
  };

  const save = () => {
    if (!commit()) return;
    dirtyRef.current = false;
    navigation.goBack();
    // Saved into a month other than this one: say where it went.
    const p = periodAt(date, book.settings.monthStart);
    const cur = periodAt(now, book.settings.monthStart);
    if (p.start !== cur.start) toast(`Saved in ${p.label}${p.year !== cur.year ? ` ${p.year}` : ''}`);
  };

  // Leaving a typed, unsaved entry asks first (Cancel and Android Back).
  dirtyRef.current = !editing && (expr !== '' || note.trim() !== '');
  const cancel = () => navigation.goBack();

  const saveAndNext = () => {
    if (!commit()) return;
    setExpr('');
    setNote('');
    setEvery(null);
    setSplit(null);
    toast('Saved. Add the next one.');
  };

  const remove = () => {
    if (!existing) return;
    if (existing.pay) {
      const pay = existing.pay;
      Alert.alert('Delete this entry?', `The payment in ${pay.group} is deleted too.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            removeEntry(pay.gid, pay.eid);
            deleteTxn(existing.id);
            navigation.goBack();
          },
        },
      ]);
      return;
    }
    if (existing.split) {
      Alert.alert('Delete this entry?', `It is also removed from ${existing.split.group}.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            removeEntry(existing.split!.gid, existing.split!.eid);
            deleteTxn(existing.id);
            navigation.goBack();
          },
        },
      ]);
      return;
    }
    const gone = deleteTxn(existing.id);
    navigation.goBack();
    if (gone) toast('Entry deleted', { label: 'Undo', onPress: () => restoreTxn(gone) });
  };

  const splitBefore = useRef<SplitState | null>(null);
  const openSplit = () => {
    setUnsplit(false);
    if (splitUnavailable) {
      Alert.alert('Split not available', `This phone cannot read the entry in ${linked?.group}. Your share stays as it was.`);
      return;
    }
    splitBefore.current = split;
    setEvery(null);
    if (!split) {
      const g = groups.find((x) => x.id === lastGroup) ?? groups[0];
      if (g) setSplit({ gid: g.id, mode: 'equal', chosen: g.members.map((m) => m.id), typed: {} });
    }
    setSplitOpen(true);
  };

  const rule = existing?.repeat ? book.repeats.find((r) => r.id === existing.repeat) : undefined;
  const bal = useMemo(() => balances(book), [book]);
  const accountChoices = visibleAccounts.map((a) => ({ key: a.id, label: a.name, sub: f(bal[a.id] ?? 0) }));

  const dateLabel = date === now ? 'Today' : shortDate(date);
  const title = editing ? 'Edit entry' : 'New entry';

  return (
    <Screen>
      <Nav
        left={{ label: 'Cancel', onPress: cancel }}
        title={title}
        right={editing ? undefined : [{ label: 'Favourites', onPress: () => setSheet('saved') }]}
      />
      <Tabs
        tabs={[
          { key: 'expense', label: 'Expense' },
          { key: 'income', label: 'Income' },
          { key: 'transfer', label: 'Transfer' },
        ]}
        value={kind}
        onChange={switchKind}
        style={kindLocked ? { opacity: 0.55 } : undefined}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" enabled={typing}>
        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
          <Pressable
            onPress={() => {
              noteRef.current?.blur();
              Keyboard.dismiss();
              setTyping(false);
            }}
            accessibilityLabel={`Amount ${showExpr(expr)} rupees`}
            style={{ paddingHorizontal: 16, paddingTop: 14, minHeight: 74 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={{ fontFamily: F.medium, fontSize: 19, color: C.fg3 }} maxFontSizeMultiplier={1.2}>
                Rs
              </Text>
              <Text
                style={{
                  flexShrink: 1,
                  fontFamily: F.semibold,
                  fontSize: exprSize,
                  lineHeight: Math.round(exprSize * 1.18),
                  letterSpacing: -1.2,
                  color: expr ? C.fg : C.fg3,
                  fontVariant: ['tabular-nums'],
                }}
                numberOfLines={3}
                maxFontSizeMultiplier={1.15}>
                {exprShown}
              </Text>
              {!typing ? (
                <View
                  style={{
                    width: 2,
                    height: Math.round(exprSize * 0.74),
                    marginBottom: Math.round(exprSize * 0.22),
                    backgroundColor: C.fg,
                    alignSelf: 'flex-end',
                    marginLeft: -4,
                  }}
                />
              ) : null}
            </View>
            {hasOp && amount !== 0 ? (
              <T v="sub" style={{ marginTop: 2 }}>
                = {amount < 0 ? `−${plain(amount)}` : plain(amount)}
              </T>
            ) : null}
          </Pressable>

          <View style={{ paddingHorizontal: 16 }}>
            <Field
              ref={noteRef}
              value={note}
              onChangeText={setNote}
              onFocus={() => setTyping(true)}
              placeholder="Note"
              maxLength={200}
              returnKeyType="done"
              accessibilityLabel="Note"
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 14 }}>
            {kind === 'transfer' ? (
              <>
                <Pick label="From" value={names.account(account)} onPress={() => setSheet('from')} />
                <Pick label="To" value={to ? names.account(to) : 'Choose'} onPress={() => setSheet('to')} warn={!!to && to === account} />
              </>
            ) : (
              <>
                {existing?.adjust ? (
                  <Pick label="Type" value="Balance adjustment" />
                ) : (
                  <Pick label="Category" value={cat ? names.cat(cat) : 'Choose'} onPress={() => setSheet('cat')} />
                )}
                <Pick label={kind === 'income' ? 'To' : 'From'} value={names.account(account)} onPress={() => setSheet('from')} />
              </>
            )}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
            <Chip icon="cal" label={dateLabel} on onPress={() => setSheet('date')} />
            {kind === 'expense' && !existing?.pay ? (
              <Chip
                icon="split"
                label={split && splitGroup ? splitGroup.name : splitUnavailable ? linked!.group : 'Split'}
                on={!!split || splitUnavailable}
                onPress={openSplit}
              />
            ) : null}
            {editing ? (
              rule ? (
                <Chip icon="repeat" label={everyLabel(rule.every)} on onPress={() => setSheet('repeat')} />
              ) : null
            ) : (
              <Chip
                icon="repeat"
                label={every ? everyLabel(every) : 'Repeat'}
                on={!!every}
                disabled={!!split}
                onPress={() => setSheet('repeat')}
              />
            )}
          </View>

          {kind === 'expense' && split && splitGroup && splitResult?.ok && amount > 0 ? (
            <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 12, color: C.fg2, lineHeight: 19 }}>
              Your share Rs {f(myShare)}
              {amount - myShare > 0 ? ` · you get back Rs ${f(amount - myShare)}` : ''}
            </T>
          ) : null}
          {amount < 0 ? (
            <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 12, color: C.warn }}>
              The total is below zero.
            </T>
          ) : null}
          {existing?.pay ? (
            <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 12, color: C.fg2 }}>
              From a payment in {existing.pay.group}. Changing the amount or date changes it there too.
            </T>
          ) : null}
          {tooBig ? (
            <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 12, color: C.warn }}>
              The most one entry can hold is Rs 999,999,999.99.
            </T>
          ) : null}
          {kind === 'transfer' && to && to === account ? (
            <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 12, color: C.warn }}>
              Pick two different accounts.
            </T>
          ) : null}
          {kind === 'expense' && split && !splitOk && amount > 0 ? (
            <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 12, color: C.warn }}>
              {!me ? 'You are not in this group.' : splitResult?.status || 'Check the split.'}
            </T>
          ) : null}
          {editing ? (
            <TextAction label="Delete entry" danger onPress={remove} style={{ marginHorizontal: 16, marginTop: 24, alignSelf: 'flex-start' }} />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Stays mounted while the note is typed: the keyboard slides over it and back
          off it, so the screen does not jump when the note gets or loses focus. */}
      <Keypad
        onKey={(k) => setExpr((e) => pressKey(e, k))}
        onSave={save}
        onSaveLong={editing ? undefined : saveAndNext}
        canSave={canSave}
      />

      {/* ---- sheets ---- */}
      <Sheet
        open={sheet === 'cat'}
        onClose={() => setSheet(null)}
        title="Category"
        right={{
          label: 'Edit',
          onPress: () => {
            setSheet(null);
            navigation.navigate('Categories', { kind: kind === 'income' ? 'income' : 'expense' });
          },
        }}>
        <ScrollView style={{ maxHeight: 420 }}>
          <Tiles
            items={ranked(kind === 'income' ? 'income' : 'expense')}
            value={cat}
            onPick={(c) => {
              setCat(c.id);
              setSheet(null);
            }}
          />
        </ScrollView>
      </Sheet>

      <Sheet
        open={sheet === 'from' || sheet === 'to'}
        onClose={() => setSheet(null)}
        title={sheet === 'to' ? 'To' : kind === 'income' ? 'To' : 'From'}
        right={{
          label: 'New account',
          onPress: () => {
            setSheet(null);
            navigation.navigate('AccountEdit');
          },
        }}>
        <ScrollView style={{ maxHeight: 440 }}>
          <Choices
            items={accountChoices}
            value={sheet === 'to' ? to : account}
            onPick={(id) => {
              if (sheet === 'to') setTo(id);
              else {
                setAccount(id);
                if (kind === 'transfer' && to === id) setTo(visibleAccounts.find((a) => a.id !== id)?.id);
              }
              setSheet(null);
            }}
          />
        </ScrollView>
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

      <Sheet open={sheet === 'repeat'} onClose={() => setSheet(null)} title={rule ? 'Repeating' : 'Repeat'}>
        {rule ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 12 }}>
            <T style={{ color: C.fg2 }}>
              {everyLabel(rule.every)} since {shortDate(rule.anchor)}. Next on {shortDate(nextOf(rule))}.
            </T>
            <TextAction
              label="Stop repeating"
              danger
              onPress={() => {
                stopRepeat(rule.id);
                setSheet(null);
                toast('Stopped. Entries already made stay.');
              }}
            />
          </View>
        ) : (
          <Choices
            items={[{ key: 'never', label: 'Never' }, ...EVERY.map((e) => ({ key: e.key, label: everyLabel(e.key) }))]}
            value={every ?? 'never'}
            onPick={(k) => {
              setEvery(k === 'never' ? null : (k as Every));
              setSheet(null);
            }}
          />
        )}
      </Sheet>

      <Sheet
        open={sheet === 'saved'}
        onClose={() => setSheet(null)}
        title="Favourites"
        right={
          amount > 0 && canSave
            ? {
                label: 'Add to favourites',
                onPress: () => {
                  setSheet(null);
                  toast(addSaved(draft()) ? 'Added to favourites' : 'Already in favourites');
                },
              }
            : undefined
        }>
        <ScrollView style={{ maxHeight: 440 }}>
          {book.saved.length === 0 ? (
            <T v="sub" style={{ paddingHorizontal: 16, paddingBottom: 16, lineHeight: 19 }}>
              Fill in an entry you add often, like rent or a bus fare, then tap "Add to favourites".
            </T>
          ) : (
            book.saved.map((s, i) => (
              <Row
                key={s.id}
                title={s.t.note || (s.t.kind === 'transfer' ? `${names.account(s.t.account)} → ${names.account(s.t.to)}` : names.cat(s.t.cat))}
                sub={s.t.kind === 'transfer' ? 'Transfer' : `${names.cat(s.t.cat)} · ${names.account(s.t.account)}`}
                value={f(s.t.amount)}
                last={i === book.saved.length - 1}
                style={{ backgroundColor: 'transparent' }}
                onPress={() => {
                  if (split) setSplit(null);
                  setKind(s.t.kind);
                  setExpr(toExpr(s.t.amount));
                  setNote(s.t.note);
                  setAccount(valid(s.t.account) ? s.t.account : account);
                  if (s.t.kind === 'transfer') setTo(s.t.to);
                  else setCat(s.t.cat);
                  setSheet(null);
                }}
                onLongPress={() =>
                  Alert.alert('Remove from favourites?', 'Entries you already added stay.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Remove', style: 'destructive', onPress: () => deleteSaved(s.id) },
                  ])
                }
              />
            ))
          )}
        </ScrollView>
      </Sheet>

      <SplitEditor
        open={splitOpen}
        onClose={() => setSplitOpen(false)}
        onCancel={() => {
          setSplit(splitBefore.current);
          setSplitOpen(false);
        }}
        onUnsplit={() => setUnsplit(true)}
        groups={groups}
        split={split}
        setSplit={setSplit}
        amount={amount}
        accountName={names.account(account)}
        uid={uid}
        onGroups={() => {
          setSplitOpen(false);
          navigation.navigate('Main', { tab: 'groups' });
        }}
      />
    </Screen>
  );
}

// ---------------------------------------------------------------- small parts

function Pick({ label, value, onPress, warn }: { label: string; value: string; onPress?: () => void; warn?: boolean }) {
  // Without onPress it is a fact, not a choice: plain text, nothing to press.
  if (!onPress) {
    return (
      <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 12, paddingVertical: 9, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}`}>
        <T v="label" style={{ fontSize: 12 }}>
          {label}
        </T>
        <T v="medium" lines={1} style={{ fontSize: 15.5, color: C.fg2 }}>
          {value}
        </T>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [
        { flex: 1, minWidth: 0, backgroundColor: pressed ? C.s2 : C.s1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, gap: 2 },
      ]}>
      <T v="label" style={{ fontSize: 12 }}>
        {label}
      </T>
      <T v="medium" lines={1} style={[{ fontSize: 15.5 }, warn && { color: C.warn }]}>
        {value}
      </T>
    </Pressable>
  );
}

function Chip({
  icon,
  label,
  on,
  onPress,
  disabled,
}: {
  icon: 'cal' | 'split' | 'repeat';
  label: string;
  on?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      style={({ pressed }) => [
        {
          height: 34,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 10,
          borderRadius: 9,
          borderWidth: 1,
          borderColor: on ? C.fg3 : C.line2,
          backgroundColor: on ? C.s1 : 'transparent',
          maxWidth: 200,
        },
        pressed && { opacity: 0.6 },
        disabled && { opacity: 0.35 },
      ]}>
      <Icon name={icon} size={15} color={on ? C.fg : C.fg2} />
      <T lines={1} style={{ fontSize: 14, color: on ? C.fg : C.fg2, flexShrink: 1 }}>
        {label}
      </T>
    </Pressable>
  );
}

// ---------------------------------------------------------------- split editor (full screen)

function SplitEditor({
  open,
  onClose,
  onCancel,
  onUnsplit,
  groups,
  split,
  setSplit,
  amount,
  accountName,
  uid,
  onGroups,
}: {
  open: boolean;
  onClose: () => void;
  onCancel: () => void;
  onUnsplit: () => void;
  groups: Group[];
  split: SplitState | null;
  setSplit: (s: SplitState | null) => void;
  amount: number;
  accountName: string;
  uid: string;
  onGroups: () => void;
}) {
  const [pickGroup, setPickGroup] = useState(false);
  const group = split ? groups.find((g) => g.id === split.gid) : undefined;
  const me = group?.members.find((m) => m.uid === uid);
  const people = useMemo(() => {
    if (!group) return [];
    const list = me ? [me, ...group.members.filter((m) => m.id !== me.id)] : group.members;
    return list.map((m) => ({ id: m.id, name: m.id === me?.id ? 'You' : m.name }));
  }, [group, me]);

  const parsed = split ? parseTyped(split.chosen, split.typed) : { values: {}, ok: true };
  const result = split && group ? computeSplit(amount, split.mode, split.chosen, parsed.values) : null;

  const update = (patch: Partial<SplitState>) => split && setSplit({ ...split, ...patch });

  const toggle = (id: string) => {
    if (!split) return;
    update({ chosen: split.chosen.includes(id) ? split.chosen.filter((x) => x !== id) : [...split.chosen, id] });
  };

  const setMode = (m: 'equal' | 'exact') => {
    if (!split) return;
    if (m === 'exact' && split.mode === 'equal' && amount > 0 && split.chosen.length) {
      const even = computeSplit(amount, 'equal', split.chosen, {}).owed;
      const typed: Record<string, string> = {};
      split.chosen.forEach((id) => (typed[id] = plain(even[id] ?? 0)));
      update({ mode: m, typed });
    } else update({ mode: m });
  };

  const done = !!split && !!group && !!me && !!result?.ok && parsed.ok && amount > 0;

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
      <Screen>
        <Nav
          left={{ label: 'Cancel', onPress: onCancel }}
          title="Split"
          right={[{ label: 'Done', strong: true, disabled: !done && !!split, onPress: onClose }]}
        />
        {!uid || groups.length === 0 ? (
          <View style={{ padding: 24, gap: 8, alignItems: 'center' }}>
            <T style={{ color: C.fg2, textAlign: 'center' }}>No groups yet</T>
            <T v="sub" style={{ textAlign: 'center' }}>
              Start or join a group to split an expense with it.
            </T>
            <TextAction label="Go to Groups" onPress={onGroups} style={{ marginTop: 8 }} />
          </View>
        ) : (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 32 }}>
              <Box style={{ marginTop: 4 }}>
                <Item label="Group" value={group?.name ?? 'Choose'} chevron onPress={() => setPickGroup(true)} />
                <Item label="Paid by" value={`You, from ${accountName}`} />
              </Box>
              {split && group ? (
                <View style={{ marginTop: 14 }}>
                  <PeopleRows
                    people={people}
                    chosen={split.chosen}
                    onToggle={toggle}
                    mode={split.mode}
                    onMode={setMode}
                    owed={result?.owed ?? {}}
                    typed={split.typed}
                    onType={(id, text) => update({ typed: { ...split.typed, [id]: text } })}
                  />
                  {amount <= 0 ? (
                    <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 12 }}>
                      Type the amount first.
                    </T>
                  ) : !me ? (
                    <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 12, color: C.warn }}>
                      You are not in this group.
                    </T>
                  ) : result?.status ? (
                    <T v="sub" style={{ paddingHorizontal: 16, paddingTop: 12, color: C.warn }}>
                      {result.status}
                    </T>
                  ) : null}
                  <TextAction
                    label="Don't split"
                    muted
                    onPress={() => {
                      setSplit(null);
                      onUnsplit();
                      onClose();
                    }}
                    style={{ marginHorizontal: 16, marginTop: 18, alignSelf: 'flex-start' }}
                  />
                </View>
              ) : null}
            </ScrollView>
          </KeyboardAvoidingView>
        )}
        <Sheet open={pickGroup} onClose={() => setPickGroup(false)} title="Group">
          <Choices
            items={groups.map((g) => ({ key: g.id, label: g.name, sub: `${g.members.length} people` }))}
            value={split?.gid}
            onPick={(gid) => {
              const g = groups.find((x) => x.id === gid);
              if (g) setSplit({ gid, mode: 'equal', chosen: g.members.map((m) => m.id), typed: {} });
              setPickGroup(false);
            }}
          />
        </Sheet>
      </Screen>
    </Modal>
  );
}

