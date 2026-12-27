import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Keyboard,
  Pressable,
  processColor,
  requireNativeComponent,
  type StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { C, F } from './theme';
import { Icon, type InputRef, Tap, toast, useBackClose } from './ui';
import { namesOf } from './parts';
import { dayLabel } from './money';
import { tick } from './tick';
import type { Props } from './nav';
import type { Book, Kind, Place } from './book/model';
import { addTxn, getBook, MAX_PAISA, Native, updateTxn, useBook } from './book/store';
import { today } from './book/calc';
import { entryFrom } from './book/entry';
import { type Said, sentenceReader } from './book/say';

/** Moves with the keyboard, and lights up words of the text field in it (WritingBar.kt). */
const Bar = requireNativeComponent<{
  open: boolean;
  /** The text's length, then for each lit word: from, to, its colour, the colour behind it. */
  lights: number[];
  row: number;
  onGone: () => void;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}>('PotliWritingBar');

const colours = (word: string, behind: string) => [processColor(word) as number, processColor(behind) as number];
const WORD = colours(C.fg, 'rgba(236,236,238,0.115)');
// The amount has the colour it will have in the list.
const MONEY: Record<Kind, number[]> = {
  expense: colours(C.expense, 'rgba(248,113,113,0.17)'),
  income: colours(C.income, 'rgba(96,165,250,0.17)'),
  transfer: colours(C.fg, 'rgba(236,236,238,0.2)'),
};

/** The words to light up. One that could still become another word waits until the typing stops. */
export function lightsOf(text: string, said: Said | null, stopped: boolean): number[] {
  const out = [text.length];
  for (const m of said?.marks ?? []) {
    if (m.open && !stopped) continue;
    out.push(m.at, m.end, ...(m.what === 'amount' ? MONEY[said!.kind ?? 'expense'] : WORD));
  }
  return out;
}

// Closed by mistake: the words are still there for a minute.
let left = { text: '', at: 0 };

/**
 * An entry as one sentence, "to qasim 450 for shawarma", typed over the home page in a slim bar
 * on the keyboard (src/book/say.ts). What it understands lights up while it is typed. Empty, it
 * offers a photo of a receipt instead.
 */
export function Writing({ navigation, date, onClose }: { navigation: Props<'Main'>['navigation']; date?: string; onClose: () => void }) {
  const book = useBook();
  const now = today();
  // Only the first text comes from here: after that the phone has the text, and the lit words in it.
  const [first] = useState(() => (Date.now() - left.at < 60_000 ? left.text : ''));
  const [text, setText] = useState(first);
  const [open, setOpen] = useState(true);
  // The two ways to a receipt, in the place of the words.
  const [choosing, setChoosing] = useState(false);
  const field = useRef<InputRef>(null);
  const words = useRef(text);
  useEffect(
    () => () => {
      left = { text: words.current, at: Date.now() };
    },
    [],
  );

  // Learning the names and the notes of a long book takes a moment: not while the bar comes up.
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAwake(true), 350);
    return () => clearTimeout(t);
  }, []);
  const read = useMemo(() => (awake ? readerOf(book, now) : null), [awake, book, now]);
  const said = useMemo(() => (read && text.trim() ? read(text) : null), [read, text]);

  const [stoppedAt, setStoppedAt] = useState<string | null>(null);
  const unsure = !!said?.marks.some((m) => m.open);
  useEffect(() => {
    if (!unsure) return;
    const t = setTimeout(() => setStoppedAt(text), 600);
    return () => clearTimeout(t);
  }, [unsure, text]);
  const lights = useMemo(() => lightsOf(text, said, stoppedAt === text), [text, said, stoppedAt]);

  const close = () => {
    setOpen(false);
    Keyboard.dismiss();
  };
  useBackClose(open, close);
  // It says itself when it is gone. In case it does not, the page behind must not stay covered.
  const closed = useRef(onClose);
  closed.current = onClose;
  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => closed.current(), 900);
    return () => clearTimeout(t);
  }, [open]);
  // The app locks when it was away: the keyboard must not come up over the lock.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background' && getBook().settings.lock) closed.current();
    });
    return () => sub.remove();
  }, []);

  // Save where I spend: asked for now, so that it is there when the entry is saved.
  const place = useRef(Promise.resolve<Place | null>(null));
  useEffect(() => {
    if (getBook().settings.place && Native?.placeNow) place.current = Native.placeNow().catch(() => null);
  }, []);

  /** `next`: the bar stays, for one more. */
  const save = (next = false) => {
    if (!open || !text.trim()) return;
    const s = said ?? readerOf(getBook(), now)(text);
    if (!s.amount || s.amount < 0) return toast('Type the amount too');
    if (s.amount > MAX_PAISA) return toast('The most one entry can hold is Rs 999,999,999.99.');
    const entry = entryFrom(getBook(), s, now, date);
    if (entry.kind === 'transfer' && !entry.to) return toast('Add a second account first');
    tick();
    words.current = '';
    if (next) {
      field.current?.clear();
      setText('');
    } else close();
    const made = addTxn(entry);
    if (made.date === now) {
      place.current.then((p) => {
        const t = p && getBook().txns.find((x) => x.id === made.id);
        if (t && !t.place) updateTxn({ ...t, place: p });
      });
    }
    // What the sentence did not say is shown here, with the way to change it.
    const names = namesOf(getBook());
    const where = made.kind === 'transfer' ? `${names.account(made.account)} to ${names.account(made.to!)}` : `${names.cat(made.cat)}, ${names.account(made.account)}`;
    const hide = toast(`Saved: ${where}${made.date === now ? '' : `, ${dayLabel(made.date, now)}`}`, {
      label: 'Edit',
      onPress: () => navigation.navigate('Add', { id: made.id }),
    });
    // It must not lie over the top of another screen.
    const off = navigation.addListener('blur', () => {
      hide();
      off();
    });
  };

  const scan = async (from: 'camera' | 'gallery') => {
    close();
    try {
      const receipt = await Native?.pickReceipt?.(from);
      if (receipt) navigation.navigate('Add', { receipt, date });
    } catch {
      toast(from === 'camera' ? 'The camera could not be opened' : 'The gallery could not be opened');
    }
  };

  // The receipt turns into the tick with the first letter, and the tick is white once there is an amount.
  const ready = !!said?.amount && said.amount > 0 && said.amount <= MAX_PAISA;
  const typed = useFade(text.length > 0);
  const lit = useFade(ready);
  const picks = useFade(choosing);

  return (
    // The bar looks for the dark sheet beside it here, so this view has to be a real one.
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? 'auto' : 'none'} collapsable={false}>
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={[StyleSheet.absoluteFill, s.dim]} />
      <Bar open={open} lights={lights} row={ROW} onGone={onClose} style={s.place}>
        <View style={s.bar}>
          <TextInput
            ref={field}
            defaultValue={first}
            onChangeText={(t) => {
              words.current = t;
              setText(t);
              setAwake(true);
              setChoosing(false);
            }}
            autoFocus
            multiline
            maxLength={200}
            placeholder="450 for biryani"
            placeholderTextColor={C.fg3}
            autoCapitalize="none"
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={() => save()}
            disableFullscreenUI
            selectionColor={C.fg2}
            cursorColor={C.fg}
            underlineColorAndroid="transparent"
            accessibilityLabel="Write an entry"
            maxFontSizeMultiplier={1.2}
            style={s.input}
          />
          <View style={s.side}>
            <Animated.View style={[s.over, { opacity: typed.off }]} pointerEvents={text ? 'none' : 'auto'}>
              <Tap onPress={() => setChoosing((c) => !c)} a11y={choosing ? 'Back to writing' : 'Scan a receipt'} keep={SLIP} scale={0.88} style={s.key} pressed={s.held}>
                <Icon name={choosing ? 'x' : 'receipt'} size={choosing ? 19 : 22} color={C.fg2} stroke={1.7} />
              </Tap>
            </Animated.View>
            <Animated.View style={[s.over, { opacity: typed.on, transform: [{ scale: typed.size }] }]} pointerEvents={text ? 'auto' : 'none'}>
              <Tap onPress={() => save()} onLongPress={() => save(true)} a11y="Save" keep={SLIP} hitSlop={8} scale={0.88} style={s.tick}>
                <Icon name="ok" size={19} color={C.fg3} stroke={2.2} />
                <Animated.View style={[s.tick, s.ready, { opacity: lit.on }]} pointerEvents="none">
                  <Icon name="ok" size={19} color={C.on} stroke={2.2} />
                </Animated.View>
              </Tap>
            </Animated.View>
          </View>
          <Animated.View style={[s.picks, { opacity: picks.on }]} pointerEvents={choosing ? 'auto' : 'none'} importantForAccessibility={choosing ? 'auto' : 'no-hide-descendants'}>
            {(['camera', 'gallery'] as const).map((from) => (
              <Tap key={from} onPress={() => scan(from)} keep={SLIP} style={s.pick} pressed={s.pickHeld}>
                <Text style={s.pickText} maxFontSizeMultiplier={1.2}>
                  {from === 'camera' ? 'Take a photo' : 'Gallery'}
                </Text>
              </Tap>
            ))}
          </Animated.View>
        </View>
      </Bar>
    </View>
  );
}

/** Nothing that is typed may take the page down: where the reader has a fault, it understood nothing. */
function readerOf(book: Book, now: string): (text: string) => Said {
  const nothing = (text: string): Said => ({ note: text.trim(), marks: [] });
  try {
    const read = sentenceReader(book, now);
    return (text) => {
      try {
        return read(text);
      } catch {
        return nothing(text);
      }
    };
  } catch {
    return nothing;
  }
}

/** Comes and goes softly. Made once, so that a typed letter does not start anything again. */
function useFade(shown: boolean) {
  const [f] = useState(() => {
    const on = new Animated.Value(shown ? 1 : 0);
    return { on, off: on.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), size: on.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) };
  });
  useEffect(() => {
    Animated.timing(f.on, { toValue: shown ? 1 : 0, duration: 140, useNativeDriver: true }).start();
  }, [shown, f]);
  return f;
}

const ROW = 50;
// The phone moves the bar up with the keyboard, and React Native does not know: a finger that
// slips a little is far from where it thinks the button is, and would lose it.
const SLIP = { top: 2000, bottom: 400, left: 24, right: 24 };

const s = StyleSheet.create({
  // Its strength is set by the bar, with the keyboard.
  dim: { backgroundColor: C.scrim, opacity: 0 },
  // Three lines at the most, and more of the same colour behind the keyboard's round corners.
  place: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 190 },
  bar: { flex: 1, flexDirection: 'row', backgroundColor: C.s1, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingLeft: 18,
    paddingRight: 0,
    paddingVertical: 0,
    fontFamily: F.regular,
    fontSize: 17.5,
    color: C.fg2,
    includeFontPadding: false,
    textAlignVertical: 'top',
  },
  side: { width: 56, height: ROW },
  over: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  key: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  held: { backgroundColor: C.s2 },
  tick: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#26282d' },
  ready: { position: 'absolute', left: 0, top: 0, backgroundColor: C.fg },
  picks: { position: 'absolute', left: 12, right: 56, top: 0, height: ROW, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.s1 },
  pick: { height: 34, borderRadius: 17, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#26282d' },
  pickHeld: { backgroundColor: C.line2 },
  pickText: { fontFamily: F.medium, fontSize: 14.5, color: C.fg },
});
