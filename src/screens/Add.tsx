import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Image, Keyboard, KeyboardAvoidingView, Linking, Modal, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from '../theme';
import {
  Box,
  Button,
  Choices,
  Icon,
  InputRef,
  Item,
  Nav,
  Row,
  Screen,
  Sheet,
  T,
  Tap,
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
  markOpened,
  Native,
  resolveCapture,
  restoreTxn,
  stopRepeat,
  updateTxn,
  useBook,
  MAX_PAISA,
} from '../book/store';
import type { Category, Draft, Every, Kind, Place, Txn } from '../book/model';
import { EVERY } from '../book/model';
import { atTime, balances, everyLabel, nextOf, periodAt, rankCats, shortDate, today } from '../book/calc';
import { DateSheet, DateTimeRow, namesOf, NoteRow, parseTyped, PeopleRows, useFmt } from '../parts';
import { computeSplit, plain } from '../money';
import { currentUid, Group, patchEntry, removeEntry, saveEntry, useEntryState, useGroups } from '../data';
import type { Props } from '../nav';
import { fromHistory, guessCat, resolveAccount } from '../book/capture';
import { noteHints, noteIndex } from '../book/notes';

import { dividesByZero, evalExpr, hasOp, pressKey, showExpr } from '../book/keypad';
import { CalcKeys } from '../calculator';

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
  // A notification from the check list: what it said, ready to save.
  const fromCap = params.capture ? book.captures?.find((s) => s.id === params.capture) : undefined;
  // The notification behind this entry or this draft, shown under the note.
  const origin = fromCap ?? (existing?.auto ? book.captures?.find((s) => s.id === existing.auto) : undefined);
  // Money between two accounts of yours ("Between your accounts?"): it opens as a transfer.
  const capMove = fromCap?.why === 'transfer' || !!fromCap?.other;
  const startKind: Kind = existing?.kind ?? saved?.t.kind ?? (capMove ? 'transfer' : fromCap?.kind) ?? params.kind ?? 'expense';
  const start = defaultsFor(startKind);
  const guessed = fromCap && startKind !== 'transfer' ? guessCat(book, { ...fromCap, kind: startKind }) : undefined;
  const capCat = validCat(guessed, startKind) ? guessed : undefined;
  const capAccount = fromCap ? resolveAccount(book, fromCap) : undefined;
  // The other account of the transfer, and which way it went: money in came from the other one.
  const capOther = capMove && fromCap?.other ? resolveAccount(book, { source: fromCap.other }) : undefined;
  const capFrom = capMove && fromCap?.kind === 'income' ? capOther : capAccount;
  const capTo = capMove ? (fromCap?.kind === 'income' ? capAccount : capOther) : undefined;

  const [kind, setKind] = useState<Kind>(startKind);
  const [expr, setExpr] = useState(
    existing ? toExpr(existing.amount) : saved ? toExpr(saved.t.amount) : fromCap?.amount ? toExpr(fromCap.amount) : '',
  );
  const [note, setNote] = useState(existing?.note ?? saved?.t.note ?? (fromCap ? fromHistory(book, fromCap)?.note ?? fromCap.merchant : undefined) ?? '');
  const savedCat = saved && validCat(saved.t.cat, startKind) ? saved.t.cat : undefined;
  const savedAccount = saved && valid(saved.t.account) ? saved.t.account : undefined;
  const savedTo = saved && valid(saved.t.to) && saved.t.to !== (savedAccount ?? start.account) ? saved.t.to : undefined;
  // An entry being edited keeps exactly what it has, even no category.
  const [cat, setCat] = useState<string | undefined>(existing ? existing.cat : savedCat ?? capCat ?? start.cat);
  const [account, setAccount] = useState<string>(existing?.account ?? savedAccount ?? (valid(capFrom) ? capFrom! : start.account));
  const [to, setTo] = useState<string | undefined>(
    existing ? existing.to : savedTo ?? (valid(capTo) && capTo !== (valid(capFrom) ? capFrom : start.account) ? capTo : start.to),
  );
  const [date, setDate] = useState(existing?.date ?? params.date ?? fromCap?.date ?? now);
  const [pickedTime, setPickedTime] = useState<[number, number] | null>(null);

  // Opening an entry the phone recorded is seeing it: its dot goes.
  useEffect(() => {
    if (existing?.fresh) markOpened(existing.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [every, setEvery] = useState<Every | null>(null);
  // Paid with money kept from earlier months: spending, but not this month's.
  const [fromSavings, setFromSavings] = useState(!!existing?.savings);
  // Longer words and a photo: kept with the entry, shown only here, never in the lists.
  const [desc, setDesc] = useState(existing?.desc ?? '');
  const [photo, setPhoto] = useState<string | undefined>(existing?.photo);
  const [photoBig, setPhotoBig] = useState(false);
  // What the form opened with: empty, or an alert's (or a saved entry's) amount and name.
  const opened = useRef({ expr, note, desc, photo, kind, account, to, cat, date }).current;
  const savedRef = useRef(false);
  const photoRef = useRef(photo);
  photoRef.current = photo;
  // A photo taken here and not saved with the entry goes when the screen closes.
  useEffect(
    () => () => {
      const p = photoRef.current;
      if (!savedRef.current && p && p !== existing?.photo) Native?.deletePhoto?.(p);
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Where it happened: the saved one when editing, else the phone's location now
  // (Save where I spend). A place found now only fits an entry for today.
  const [place, setPlace] = useState<Place | undefined>(existing ? existing.place : fromCap?.place);
  const [placeIsNow, setPlaceIsNow] = useState(false);
  useEffect(() => {
    if (existing || fromCap?.place || !book.settings.place || !Native?.placeNow) return;
    let live = true;
    Native.placeNow()
      .then((p) => {
        if (live && p) {
          setPlace(p);
          setPlaceIsNow(true);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shownPlace = place && (!placeIsNow || date === now) ? place : undefined;
  const openMap = (p: Place) =>
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`).catch(() => {});
  const [split, setSplit] = useState<SplitState | null>(null);
  const [sheet, setSheet] = useState<null | 'cat' | 'from' | 'to' | 'date' | 'repeat' | 'saved' | 'photo'>(null);
  const formRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // While the description is typed, its last line stays in view above the keyboard.
  const descing = useRef(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  // The note has the keyboard: notes written before are offered under it.
  const [noteOn, setNoteOn] = useState(false);
  // A category picked by hand here stays, whatever note is picked after it.
  const catPicked = useRef(false);
  // Room the form does not need goes to the keys (taller keys, as Money Manager has
  // them) instead of an empty band above the amount. The keys grow ONCE, when the
  // screen opens, and after that only give room back when the form needs more.
  // Growing and shrinking freely made them bounce every frame (one step of key
  // height moves the form by about 10, so a spare of 5 flipped to -5 and back).
  // The line under the amount always keeps its place, so a sum never moves them.
  const [extraKey, setExtraKey] = useState(0);
  const boxH = useRef(0);
  const bodyH = useRef(0);
  const keysSet = useRef(false);
  const fitKeys = () => {
    if (typing || !boxH.current || !bodyH.current) return;
    // The place row (Save where I spend) comes a moment later: keep its 46 free from
    // the start, so the keys do not shrink under a finger when it arrives.
    const placeComing = !place && !existing && !fromCap?.place && book.settings.place && Native?.placeNow ? 46 : 0;
    const spare = boxH.current - bodyH.current - placeComing;
    if (!keysSet.current) {
      keysSet.current = true;
      if (spare > 10) setExtraKey(Math.min(16, Math.floor(spare / 10)));
    } else if (spare < -2) {
      setExtraKey((e) => Math.max(0, e - Math.ceil(-spare / 10)));
    }
  };
  const insets = useSafeAreaInsets();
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
  const exprSize = expr.length > 22 ? 20 : expr.length > 16 ? 22 : expr.length > 10 ? 25 : 28;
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
      setNoteOn(false);
    });
    // Once the keyboard is fully up, the description and what is under it sit above it.
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      if (descing.current) setTimeout(() => formRef.current?.scrollToEnd({ animated: true }), 60);
    });
    return () => {
      sub.remove();
      shown.remove();
    };
  }, []);

  const amount = evalExpr(expr) ?? 0;
  const isSum = hasOp(expr);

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
      ...(kind === 'expense' && fromSavings && !existing?.adjust ? { savings: true } : {}),
      ...(shownPlace ? { place: shownPlace } : {}),
      ...(desc.trim() ? { desc: desc.trim() } : {}),
      ...(photo ? { photo } : {}),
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
      const next: Txn = { ...existing, ...base, ...(pickedTime ? { created: atTime(date, pickedTime[0], pickedTime[1]) } : {}) };
      if (!base.split) delete next.split;
      if (!base.savings) delete next.savings;
      if (!base.place) delete next.place;
      if (!base.desc) delete next.desc;
      if (!base.photo) delete next.photo;
      // A photo taken out or swapped: the old file goes.
      if (existing.photo && existing.photo !== photo) Native?.deletePhoto?.(existing.photo);
      if (next.kind === 'transfer') delete next.cat;
      else delete next.to;
      updateTxn(next);
    } else {
      let repeat: string | undefined;
      if (every && !split) repeat = addRepeat({ every, anchor: date, done: 1, t: draft() }).id;
      const made = addTxn({ ...base, ...(repeat ? { repeat } : {}), ...(pickedTime ? { created: atTime(date, pickedTime[0], pickedTime[1]) } : {}) });
      // From the check list: it leaves the list, and its bank's account and the shop's category are learned.
      if (fromCap) resolveCapture(fromCap.id, made);
    }
    return true;
  };

  const save = () => {
    if (!commit()) return;
    savedRef.current = true;
    dirtyRef.current = false;
    navigation.goBack();
    // Saved into a month other than this one: say where it went.
    const p = periodAt(date, book.settings.monthStart);
    const cur = periodAt(now, book.settings.monthStart);
    if (p.start !== cur.start) toast(`Saved in ${p.label}${p.year !== cur.year ? ` ${p.year}` : ''}`);
  };

  // Leaving a typed, unsaved entry asks first (Cancel and Android Back). One that came in
  // filled, from an alert or a saved entry, asks only once something in it was changed:
  // opened just to look at, it goes back quietly and stays where it was.
  const hasInput = expr !== '' || note.trim() !== '' || desc.trim() !== '' || !!photo;
  const changed =
    expr !== opened.expr ||
    note.trim() !== opened.note.trim() ||
    desc.trim() !== opened.desc.trim() ||
    photo !== opened.photo ||
    kind !== opened.kind ||
    account !== opened.account ||
    to !== opened.to ||
    cat !== opened.cat ||
    date !== opened.date;
  dirtyRef.current = !editing && hasInput && changed;
  const cancel = () => navigation.goBack();

  const saveAndNext = () => {
    if (!commit()) return;
    setExpr('');
    setNote('');
    // The photo was saved with the entry: only forget it here.
    setDesc('');
    setPhoto(undefined);
    setEvery(null);
    setSplit(null);
    setFromSavings(false);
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

  // The time it was added goes with its day: now for a new entry, the saved time for an old one.
  // The entry's time: what was picked, else its saved time, else now.
  const timeMs = pickedTime ? atTime(date, pickedTime[0], pickedTime[1]) : existing ? existing.created : Date.now();
  const chooseTime = async () => {
    const t = new Date(timeMs);
    const r = await Native?.pickTime?.(t.getHours(), t.getMinutes()).catch(() => null);
    if (r) setPickedTime([r.hour, r.minute]);
  };

  // ---------------------------------------------------------------- the screen

  const closeKeyboard = () => {
    noteRef.current?.blur();
    Keyboard.dismiss();
    setTyping(false);
  };
  const amountText = amount < 0 ? `−${plain(amount)}` : plain(amount);
  // The kind's colour, as in Money Manager: its box, the line under the amount and the Save key. A transfer stays white.
  const tint = kind === 'expense' ? C.expense : kind === 'income' ? C.income : C.fg;
  const zero = dividesByZero(expr);
  const catValue = existing?.adjust ? 'Adjustment' : cat ? names.cat(cat) : 'Choose';
  const catKind = kind === 'income' ? 'income' : 'expense';
  const allCats = ranked(catKind);

  const navRight = editing
    ? [{ icon: 'trash' as const, a11y: 'Delete entry', onPress: remove }]
    : [{ icon: 'star' as const, a11y: 'Favourites', onPress: () => setSheet('saved') }];

  const placeX = (
    <Pressable
      onPress={() => {
        setPlace(undefined);
        setPlaceIsNow(false);
      }}
      accessibilityLabel="Leave the place out"
      hitSlop={8}
      style={({ pressed }) => [{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 }, pressed && { backgroundColor: C.s1 }]}>
      <Icon name="x" size={16} color={C.fg3} />
    </Pressable>
  );
  const placeRow = shownPlace ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40, marginTop: 2 }}>
      <Pressable
        onPress={() => openMap(shownPlace)}
        accessibilityRole="link"
        accessibilityLabel={`${shownPlace.name ?? 'Place'}. Open in Maps`}
        hitSlop={6}
        style={({ pressed }) => [{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }, pressed && { opacity: 0.6 }]}>
        <Icon name="pin" size={16} color={C.fg3} />
        <T v="sub" lines={1} style={{ color: C.fg2, flexShrink: 1 }}>
          {shownPlace.name ?? 'Place saved'}
        </T>
      </Pressable>
      {placeX}
    </View>
  ) : null;
  const originText = origin?.text ? (
    <T v="sub" lines={2} style={{ color: C.fg3, paddingTop: 8 }}>
      {origin.text}
    </T>
  ) : null;

  const showSplit = kind === 'expense' && !existing?.pay;
  // An entry being edited shows Repeat only if it already repeats: editing cannot start one.
  const showRepeat = !editing || !!rule;
  // A photo from the camera or the gallery; a new one replaces one taken here.
  const takePhoto = async (from: 'camera' | 'gallery') => {
    setSheet(null);
    try {
      const p = await Native?.pickPhoto?.(from);
      if (!p) return;
      if (photo && photo !== existing?.photo) Native?.deletePhoto?.(photo);
      setPhoto(p);
    } catch {
      toast('That photo could not be added');
    }
  };
  const dropPhoto = () => {
    if (photo && photo !== existing?.photo) Native?.deletePhoto?.(photo);
    setPhoto(undefined);
  };
  const optKeys = (
    <>
      {showSplit ? (
        <Opt
          fill
          name="Split"
          icon={(c) => <Icon name="split" size={19} color={c} />}
          label={split && splitGroup ? splitGroup.name : splitUnavailable ? linked!.group : undefined}
          a11y={split && splitGroup ? `Split with ${splitGroup.name}` : 'Split with a group'}
          on={!!split || splitUnavailable}
          onPress={openSplit}
        />
      ) : null}
      {showRepeat ? (
        <Opt
          fill
          name="Repeat"
          icon={(c) => <Icon name="repeat" size={19} color={c} />}
          label={rule ? everyLabel(rule.every) : every ? everyLabel(every) : undefined}
          a11y={rule ? `Repeats ${everyLabel(rule.every)}` : every ? `Repeats ${everyLabel(every)}` : 'Repeat'}
          on={!!rule || !!every}
          disabled={!rule && !!split}
          onPress={() => setSheet('repeat')}
        />
      ) : null}
    </>
  );

  // Notes written before for this kind of entry, offered while the note is typed (as in Money Manager).
  const pastNotes = useMemo(() => noteIndex(book.txns, kind), [book.txns, kind]);
  const hints = noteOn && !existing?.adjust ? noteHints(pastNotes, note) : [];
  const pickHint = (h: { note: string; cat?: string }) => {
    setNote(h.note);
    // Its usual category too, unless one was picked by hand here.
    if (kind !== 'transfer' && h.cat && !catPicked.current && validCat(h.cat, kind)) setCat(h.cat);
    Keyboard.dismiss();
  };

  const notes = (
    <>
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
    </>
  );

  const sheets = (
    <>
      <Sheet
        open={sheet === 'cat'}
        onClose={() => setSheet(null)}
        title="Category"
        right={{
          icon: 'pen',
          a11y: 'Edit categories',
          onPress: () => {
            setSheet(null);
            navigation.navigate('Categories', { kind: catKind });
          },
        }}>
        <ScrollView style={{ maxHeight: 420 }}>
          <Tiles
            items={allCats}
            value={cat}
            onPick={(c) => {
              setCat(c.id);
              catPicked.current = true;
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
          icon: 'plus',
          a11y: 'New account',
          onPress: () => {
            setSheet(null);
            navigation.navigate('AccountEdit');
          },
        }}>
        <ScrollView style={{ maxHeight: 440 }}>
          <Choices
            // A transfer only moves money between your own accounts: names, no balances.
            items={kind === 'transfer' ? accountChoices.map((a) => ({ key: a.key, label: a.label })) : accountChoices}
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
                icon: 'plus',
                a11y: 'Add this entry to favourites',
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
              Fill in an entry you add often, like rent or a bus fare, then tap +.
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
    </>
  );

  return (
    <Screen>
      <Nav left={{ icon: 'x', a11y: 'Close', onPress: cancel }} title={editing ? 'Edit entry' : 'New entry'} right={navRight} />
      <Segments items={KINDS} value={kind} onChange={switchKind} disabled={kindLocked} />
      {/* The amount stays put under the kinds; only the rows below it scroll. */}
      <Pressable
        onPress={closeKeyboard}
        accessibilityLabel={`Amount ${showExpr(expr)} rupees`}
        style={{
          marginHorizontal: 16,
          marginBottom: 12,
          paddingTop: 6,
          paddingBottom: 8,
          minHeight: 50,
          justifyContent: 'flex-end',
          // The line under the amount takes the kind's colour, as the field being typed.
          borderBottomWidth: 1.5,
          borderBottomColor: tint,
        }}>
        {/* From the left: Rs, the figures light and white with the signs in grey, and
            the total on the right only once there is a sum to work out. */}
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ fontFamily: F.medium, fontSize: 15, color: C.fg3 }} maxFontSizeMultiplier={1.2}>
            Rs
          </Text>
          <Text
            style={{
              flexShrink: 1,
              fontFamily: F.regular,
              fontSize: exprSize,
              lineHeight: Math.round(exprSize * 1.22),
              letterSpacing: -0.2,
              color: expr ? C.fg : C.fg3,
              fontVariant: ['tabular-nums'],
            }}
            numberOfLines={3}
            maxFontSizeMultiplier={1.15}>
            {exprShown.split(/( [+\u2212\u00d7\u00f7] )/).map((part, i) =>
              i % 2 ? (
                <Text key={i} style={{ color: C.fg3 }}>
                  {part}
                </Text>
              ) : (
                part
              ),
            )}
          </Text>
          <View style={{ flex: 1 }} />
          {zero ? (
            <Text style={{ fontFamily: F.regular, fontSize: 13, color: C.warn }} maxFontSizeMultiplier={1.15}>
              Cannot divide by 0
            </Text>
          ) : isSum && amount !== 0 ? (
            <Text style={{ fontFamily: F.medium, fontSize: 15, color: tint, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.15}>
              = {amountText}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" enabled={typing}>
        {/* Everything sits on top of the keys, so no gap opens between the form and them. */}
        <ScrollView
          ref={formRef}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          onLayout={(e) => {
            boxH.current = e.nativeEvent.layout.height;
            fitKeys();
          }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', paddingBottom: 14 }}>
          <View
            onLayout={(e) => {
              // 14: the padding under the form.
              bodyH.current = e.nativeEvent.layout.height + 14;
              fitKeys();
            }}>
          <Box>
            <DateTimeRow date={date} ms={timeMs} onDate={() => setSheet('date')} onTime={chooseTime} />
            {kind === 'transfer' ? (
              <Item label="From" value={names.account(account)} chevron onPress={() => setSheet('from')} />
            ) : existing?.adjust ? (
              <Item label="Type" value="Adjustment" />
            ) : (
              <Item label="Category" value={catValue} chevron onPress={() => setSheet('cat')} />
            )}
            {kind === 'transfer' ? (
              <Item label="To" value={to ? names.account(to) : 'Choose'} chevron onPress={() => setSheet('to')} />
            ) : (
              <Item label="Account" value={names.account(account)} chevron onPress={() => setSheet('from')} />
            )}
            <NoteRow
              inputRef={noteRef}
              value={note}
              onChange={setNote}
              onFocus={() => {
                setTyping(true);
                setNoteOn(true);
              }}
            />
            {hints.map((h) => (
              <Pressable
                key={h.note}
                onPress={() => pickHint(h)}
                accessibilityRole="button"
                accessibilityLabel={`Use the note ${h.note}`}
                style={({ pressed }) => [ds.hint, pressed && { backgroundColor: C.s2 }]}>
                <T lines={1} style={{ flex: 1 }}>
                  {h.note}
                </T>
                {h.cat && kind !== 'transfer' ? (
                  <T v="sub" lines={1} style={{ maxWidth: 120 }}>
                    {names.cat(h.cat)}
                  </T>
                ) : null}
              </Pressable>
            ))}
          </Box>
          {/* Description: its own line under the rows, as in Money Manager, with the camera
              on its right. It grows with the words; the whole form scrolls, never the line. */}
          <View style={ds.desc}>
            <TextInput
              value={desc}
              onChangeText={setDesc}
              onFocus={() => {
                descing.current = true;
                setTyping(true);
                setNoteOn(false);
                setTimeout(() => formRef.current?.scrollToEnd({ animated: true }), 300);
              }}
              onBlur={() => (descing.current = false)}
              onContentSizeChange={() => {
                if (descing.current) formRef.current?.scrollToEnd({ animated: false });
              }}
              placeholder="Description"
              placeholderTextColor={C.fg3}
              multiline
              maxLength={2000}
              selectionColor={C.fg2}
              cursorColor={C.fg}
              accessibilityLabel="Description"
              maxFontSizeMultiplier={1.3}
              style={ds.descInput}
            />
            <Pressable
              onPress={() => setSheet('photo')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={photo ? 'Change the photo' : 'Add a photo'}
              style={({ pressed }) => [ds.cam, pressed && { opacity: 0.5 }]}>
              <Icon name="camera" size={22} color={C.fg2} />
            </Pressable>
          </View>
          {photo ? (
            <Pressable onPress={() => setPhotoBig(true)} accessibilityRole="imagebutton" accessibilityLabel="Photo. Open it large" style={ds.photo}>
              <Image source={{ uri: `file://${photo}` }} style={ds.fill} resizeMode="cover" />
              <Pressable onPress={dropPhoto} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove the photo" style={ds.photoX}>
                <Icon name="x" size={18} color="#ffffff" />
              </Pressable>
            </Pressable>
          ) : null}
          {placeRow || originText ? (
            <View style={{ paddingHorizontal: 18, paddingTop: 4 }}>
              {placeRow}
              {originText}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 12 }}>{optKeys}</View>
          {notes}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Stays mounted while the note is typed: the keyboard slides over it and back
          off it, so the screen does not jump when the note gets or loses focus. */}
      <CalcKeys
        onKey={(k) => setExpr((e) => pressKey(e, k))}
        onDone={save}
        onDoneLong={editing ? undefined : saveAndNext}
        doneLabel="Save"
        doneColor={tint}
        canDone={canSave}
        keyHeight={Math.max(54, Math.min(66, Math.round((win.height - 640) / 5))) + extraKey}
      />
      <View style={{ height: insets.bottom, backgroundColor: C.bg }} />
      {sheets}
      <Sheet open={sheet === 'photo'} onClose={() => setSheet(null)} title={photo ? 'Change the photo' : 'Add a photo'}>
        <Choices
          items={[
            { key: 'camera', label: 'Take a photo' },
            { key: 'gallery', label: 'Choose from the gallery' },
          ]}
          onPick={(k) => takePhoto(k as 'camera' | 'gallery')}
        />
      </Sheet>
      <Modal visible={photoBig && !!photo} transparent animationType="fade" onRequestClose={() => setPhotoBig(false)} statusBarTranslucent>
        <Pressable onPress={() => setPhotoBig(false)} accessibilityLabel="Close the photo" style={ds.big}>
          {photo ? <Image source={{ uri: `file://${photo}` }} style={ds.fill} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>
    </Screen>
  );
}

// ---------------------------------------------------------------- small parts

// As in Money Manager: Expense in the middle, where the thumb is.
const KINDS: Array<{ key: Kind; label: string }> = [
  { key: 'income', label: 'Income' },
  { key: 'expense', label: 'Expense' },
  { key: 'transfer', label: 'Transfer' },
];

const ds = {
  desc: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, gap: 10, marginHorizontal: 16, marginTop: 6, borderBottomWidth: 1, borderBottomColor: C.line2 },
  descInput: { flex: 1, fontFamily: F.regular, fontSize: 16, lineHeight: 22, color: C.fg, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 0, textAlignVertical: 'top' as const },
  cam: { paddingTop: 11, paddingBottom: 8 },
  photo: { marginHorizontal: 16, marginTop: 12, height: 150, borderRadius: 8, overflow: 'hidden' as const, backgroundColor: C.s1 },
  photoX: { position: 'absolute' as const, top: 6, right: 6, width: 32, height: 32, borderRadius: 16, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: 'rgba(0,0,0,0.35)' },
  fill: { width: '100%' as const, height: '100%' as const },
  big: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center' as const, justifyContent: 'center' as const },
  // A note written before, lined up under the note being typed (14 + 64 + 10).
  hint: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 44, paddingLeft: 88, paddingRight: 14, borderTopWidth: 1, borderTopColor: C.line },
};


/**
 * Income, Expense and Transfer as three boxes under the title, as in Money
 * Manager: the chosen one is outlined and written in its colour, red, blue or
 * white, the same colour as the line under the amount and the Save key.
 */
function Segments({
  items,
  value,
  onChange,
  disabled,
}: {
  items: Array<{ key: Kind; label: string }>;
  value: Kind;
  onChange: (k: Kind) => void;
  disabled?: boolean;
}) {
  return (
    <View
      style={[{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 6 }, disabled && { opacity: 0.55 }]}
      accessibilityRole="tablist">
      {items.map((it) => {
        const on = it.key === value;
        const color = it.key === 'expense' ? C.expense : it.key === 'income' ? C.income : C.fg;
        return (
          <Pressable
            key={it.key}
            onPress={() => onChange(it.key)}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              { flex: 1, height: 40, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: C.s1 },
              { borderColor: on ? color : C.line },
              pressed && !on && { backgroundColor: C.s2 },
            ]}>
            <Text style={{ fontFamily: on ? F.semibold : F.medium, fontSize: 15.5, color: on ? color : C.fg3 }} maxFontSizeMultiplier={1.3}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Date, Split, Repeat, From savings. Off: a square icon key. On: white, and it
 * says what it is set to (the group, Monthly). `wide` is the date: always its words.
 */
function Opt({
  icon,
  label,
  name,
  a11y,
  on,
  wide,
  fill,
  onPress,
  disabled,
}: {
  icon: (color: string) => React.ReactNode;
  label?: string;
  /** The option's own word, shown while it is off (fill keys only). */
  name?: string;
  a11y: string;
  on?: boolean;
  wide?: boolean;
  /** Shares the row with the other options, with its word under no circumstance hidden. */
  fill?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const showLabel = wide || fill || (on && !!label);
  if (fill && !(on && label)) label = name;
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      a11y={a11y}
      selected={!!on}
      scale={0.95}
      style={[
        {
          height: 46,
          borderRadius: 14,
          backgroundColor: on ? C.fg : C.s1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        },
        showLabel ? { paddingHorizontal: fill ? 8 : 14, maxWidth: wide || fill ? undefined : 150 } : { width: 46 },
        wide && { flexGrow: 1, flexBasis: 130, justifyContent: 'flex-start' },
        fill && { flex: 1, minWidth: 0 },
        disabled && { opacity: 0.35 },
      ]}
      pressed={{ backgroundColor: on ? '#cfd0d4' : C.s2 }}>
      {icon(on ? C.on : wide ? C.fg3 : C.fg2)}
      {showLabel ? (
        <T lines={1} style={{ fontSize: 14.5, flexShrink: 1, color: on ? C.on : C.fg, fontFamily: on ? F.medium : F.regular }}>
          {label}
        </T>
      ) : null}
    </Tap>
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
          left={{ icon: 'x', a11y: 'Cancel', onPress: onCancel }}
          title="Split"
          right={[{ icon: 'ok', a11y: 'Done', primary: true, disabled: !done && !!split, onPress: onClose }]}
        />
        {!uid || groups.length === 0 ? (
          <View style={{ padding: 24, gap: 8, alignItems: 'center' }}>
            <T style={{ color: C.fg2, textAlign: 'center' }}>No groups yet</T>
            <T v="sub" style={{ textAlign: 'center' }}>
              Start or join a group to split an expense with it.
            </T>
            <Button label="Go to Groups" icon="people" kind="sec" onPress={onGroups} style={{ marginTop: 12 }} />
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

