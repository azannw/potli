/** The writing bar on the home page (src/writing.tsx): what lights up, and what it saves. */
import React from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { lightsOf, Writing } from '../src/writing';
import { toast, ToastHost } from '../src/ui';
import { getBook, replaceBook } from '../src/book/store';
import { freshBook } from '../src/book/model';
import { readSentence } from '../src/book/say';
import { addDays, today } from '../src/book/calc';

let mockPhoto: string | null = 'file:///shot.jpg';
let mockPlace: () => Promise<unknown> = async () => null;
const mockPicks: string[] = [];
jest.mock('../src/book/store', () => {
  require('react-native').NativeModules.Hisaab = {
    pickReceipt: async (from: string) => {
      mockPicks.push(from);
      if (mockPhoto === 'broken') throw new Error('photo');
      return mockPhoto;
    },
    placeNow: () => mockPlace(),
    save: async () => true,
    sync() {},
  };
  return jest.requireActual('../src/book/store');
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

let screen: ReactTestRenderer;
const navigate = jest.fn();
const blurs = new Set<() => void>();
const addListener = (_: string, f: () => void) => {
  blurs.add(f);
  return () => blurs.delete(f);
};
const onClose = jest.fn();
const open = (date?: string) =>
  act(async () => {
    screen = create(
      <>
        <Writing navigation={{ navigate, addListener } as never} date={date} onClose={onClose} />
        <ToastHost />
      </>,
    );
  });
/** Every node that has props: the stand-in for the phone's own bar has one without. */
const nodes = (ok: (n: ReactTestInstance) => unknown) => screen.root.findAll((n) => !!n.props && !!ok(n));
const field = () => nodes((n) => (n.type as unknown) === 'TextInput')[0];
const type = (t: string) => act(async () => field().props.onChangeText(t));
const press = (name: string, how: 'onPress' | 'onLongPress' = 'onPress') =>
  act(async () => {
    nodes((n) => (n.props.accessibilityLabel === name || n.props.a11y === name) && n.props[how])[0].props[how]();
  });
/** A button that has its name written on it. */
const tap = (name: string) =>
  act(async () => nodes((n) => n.props.onPress && n.findAll((c) => (c.type as unknown) === 'Text' && c.props?.children === name).length === 1).at(-1)!.props.onPress());
const texts = () => nodes((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));
const bar = () => nodes((n) => n.props.onGone && n.props.lights)[0];
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const saved = () => getBook().txns;
const catName = (id?: string) => getBook().cats.find((c) => c.id === id)?.name;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(Date.now() + 10 * 60_000);
  mockPhoto = 'file:///shot.jpg';
  mockPlace = async () => null;
  mockPicks.length = 0;
  navigate.mockClear();
  onClose.mockClear();
  blurs.clear();
  const b = freshBook();
  replaceBook({
    ...b,
    accounts: [
      { id: 'cash', name: 'Cash', group: 'cash', start: 0 },
      { id: 'hbl', name: 'HBL', group: 'bank', start: 0 },
    ],
  });
});
afterEach(async () => {
  await act(async () => screen?.unmount());
  jest.useRealTimers();
});

test('a sentence is saved with the tick, and the bar goes', async () => {
  await open();
  await type('to qasim 450 for shawarma');
  await press('Save');
  expect(saved()).toHaveLength(1);
  expect(saved()[0]).toMatchObject({ kind: 'expense', amount: 45000, date: today(), note: 'Qasim for shawarma', account: 'cash' });
  expect(catName(saved()[0].cat)).toBe('Food');
  expect(texts()).toContain('Saved: Food, Cash');
  expect(bar().props.open).toBe(false);
  // Pressed twice: saved once.
  await press('Save');
  expect(saved()).toHaveLength(1);
  // It says that it is gone.
  await act(async () => bar().props.onGone());
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('the page does not stay covered when the bar never says that it is gone', async () => {
  await open();
  await press('Close');
  expect(onClose).not.toHaveBeenCalled();
  await wait(1000);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('Enter saves too, and Edit opens the entry', async () => {
  await open();
  await type('450 biryani yesterday from hbl');
  await act(async () => field().props.onSubmitEditing());
  expect(saved()[0]).toMatchObject({ amount: 45000, date: addDays(today(), -1), account: 'hbl' });
  expect(texts()).toContain('Saved: Food, HBL, Yesterday');
  await tap('Edit');
  expect(navigate).toHaveBeenCalledWith('Add', { id: saved()[0].id });
});

test('the message goes with the page, and takes no other message with it', async () => {
  await open();
  await type('450 biryani');
  await press('Save');
  expect(texts()).toContain('Saved: Food, Cash');
  await act(async () => [...blurs].forEach((f) => f()));
  expect(texts()).not.toContain('Saved: Food, Cash');
  expect(blurs.size).toBe(0);

  await act(async () => screen.unmount());
  await open();
  await type('90 samosa');
  await press('Save');
  await act(async () => void toast('Something else'));
  await act(async () => [...blurs].forEach((f) => f()));
  expect(texts()).toContain('Something else');
});

test('between two accounts', async () => {
  await open();
  await type('moved 5000 from hbl');
  await press('Save');
  expect(saved()[0]).toMatchObject({ kind: 'transfer', amount: 500000, account: 'hbl', to: 'cash' });
  expect(texts()).toContain('Saved: HBL to Cash');
});

test('with one account there is nowhere to move it: nothing is saved', async () => {
  replaceBook({ ...getBook(), accounts: getBook().accounts.slice(1) });
  await open();
  await type('moved 5000 from hbl');
  await press('Save');
  expect(saved()).toHaveLength(0);
  expect(texts()).toContain('Add a second account first');
  expect(bar().props.open).toBe(true);
});

test('without an amount, or with one that is too big, nothing is saved and the bar stays', async () => {
  await open();
  await type('biryani');
  await press('Save');
  expect(texts()).toContain('Type the amount too');
  await type('biryani 99999999999');
  await press('Save');
  expect(saved()).toHaveLength(0);
  expect(bar().props.open).toBe(true);
});

test('a fault in the reader never takes the page down', async () => {
  const fault = () => {
    throw new TypeError('fault');
  };
  const say = require('../src/book/say') as { sentenceReader: unknown };
  const real = say.sentenceReader;
  try {
    for (const broken of [() => fault, fault]) {
      say.sentenceReader = broken;
      await open();
      await wait(400);
      await type('450 for biryani');
      expect(field()).toBeTruthy();
      expect(bar().props.lights).toEqual([15]);
      await press('Save');
      expect(saved()).toHaveLength(0);
      await act(async () => screen.unmount());
    }
  } finally {
    say.sentenceReader = real;
  }
  await open();
});

test('hold the tick: saved, and ready for one more', async () => {
  await open();
  await type('60 chai');
  await press('Save', 'onLongPress');
  expect(saved()).toHaveLength(1);
  expect(bar().props.open).toBe(true);
  expect(bar().props.lights).toEqual([0]);
  await type('90 samosa');
  await press('Save');
  expect(saved().map((t) => t.amount)).toEqual([6000, 9000]);
});

test('on another day of the calendar', async () => {
  const day = addDays(today(), -12);
  await open(day);
  await type('450 biryani');
  await press('Save');
  expect(saved()[0].date).toBe(day);
});

test('saved before the phone knows where it is: the place comes after', async () => {
  replaceBook({ ...getBook(), settings: { ...getBook().settings, place: true } });
  let found: (p: unknown) => void = () => {};
  mockPlace = () => new Promise((r) => (found = r));
  await open();
  await type('450 biryani');
  await press('Save');
  expect(saved()[0].place).toBeUndefined();
  const place = { lat: 31.5, lng: 74.3, name: 'Main Market, Lahore' };
  await act(async () => found(place));
  expect(saved()[0].place).toEqual(place);
});

describe('a receipt', () => {
  test('its photo opens a new entry that reads it', async () => {
    const day = addDays(today(), -2);
    await open(day);
    await press('Scan a receipt');
    await tap('Gallery');
    expect(mockPicks).toEqual(['gallery']);
    expect(bar().props.open).toBe(false);
    expect(navigate).toHaveBeenCalledWith('Add', { receipt: 'file:///shot.jpg', date: day });
  });

  test('no photo was taken: nothing opens', async () => {
    mockPhoto = null;
    await open();
    await press('Scan a receipt');
    await tap('Take a photo');
    expect(mockPicks).toEqual(['camera']);
    expect(navigate).not.toHaveBeenCalled();
  });

  test('the camera cannot be opened: it says so', async () => {
    mockPhoto = 'broken';
    await open();
    await press('Scan a receipt');
    await tap('Take a photo');
    expect(texts()).toContain('The camera could not be opened');
  });
});

test('what was typed is still there a moment after it was closed, and gone after a minute', async () => {
  await open();
  await type('450 biry');
  await press('Close');
  await act(async () => screen.unmount());
  await open();
  expect(field().props.defaultValue).toBe('450 biry');
  await act(async () => screen.unmount());
  jest.setSystemTime(Date.now() + 61_000);
  await open();
  expect(field().props.defaultValue).toBe('');
  await type('450 biryani');
  await press('Save');
  await act(async () => screen.unmount());
  await open();
  expect(field().props.defaultValue).toBe('');
});

describe('the words that light up', () => {
  const b = freshBook();
  b.accounts = [{ id: 'cash', name: 'Cash', group: 'cash', start: 0 }];
  const words = (text: string, stopped = false) => {
    const l = lightsOf(text, readSentence(text, b, '2026-12-25'), stopped);
    expect(l[0]).toBe(text.length);
    expect((l.length - 1) % 4).toBe(0);
    return Array.from({ length: (l.length - 1) / 4 }, (_, i) => ({ word: text.slice(l[i * 4 + 1], l[i * 4 + 2]), ink: l[i * 4 + 3], chip: l[i * 4 + 4] }));
  };

  test('each one with its colours, the amount in the colour of its kind', () => {
    const [who, sum, what] = words('to qasim 450 for shawarma');
    expect([who.word, sum.word, what.word]).toEqual(['qasim', '450', 'shawarma']);
    expect(who.ink).toBe(what.ink);
    expect(sum.ink).not.toBe(who.ink);
    const income = words('received 50000 salary').find((w) => w.word === '50000')!;
    expect(income.ink).not.toBe(sum.ink);
  });

  test('a word that may still become another one waits until the typing stops', () => {
    expect(words('to qa').map((w) => w.word)).toEqual([]);
    expect(words('to qa', true).map((w) => w.word)).toEqual(['qa']);
    expect(words('to qa ').map((w) => w.word)).toEqual(['qa']);
  });

  test('in the bar: at once for a known word, a moment later for the other', async () => {
    await open();
    await type('450 for qa');
    const n = () => (bar().props.lights.length - 1) / 4;
    expect(n()).toBe(1);
    await wait(650);
    expect(n()).toBe(2);
    await type('450 for shawarma');
    expect(n()).toBe(2);
  });
});
