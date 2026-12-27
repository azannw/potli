/** The New entry screen, opened with the photo of a receipt: while it is read, and after. */
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import Add, { Segments } from '../src/screens/Add';
import { DateSheet } from '../src/parts';
import { DemoBook } from '../src/book/store';
import { freshBook } from '../src/book/model';
import { addDays, today } from '../src/book/calc';

interface Got {
  path: string;
  lines: Array<{ t: string; p: number[] }>;
}
const mockScans: Array<{ photo: string; done: (got: Got) => void; fail: () => void }> = [];
const mockDelete = jest.fn();
jest.mock('../src/book/store', () => {
  require('react-native').NativeModules.Hisaab = {
    readReceipt: (photo: string) => new Promise((done, fail) => mockScans.push({ photo, done, fail: () => fail(new Error('photo')) })),
    pickPhoto: async () => '/photos/own.jpg',
    deletePhoto: (p: string) => mockDelete(p),
    save: async () => true,
    sync() {},
  };
  return jest.requireActual('../src/book/store');
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
// Nobody is signed in: no groups.
jest.mock('../src/data', () => ({
  currentUid: () => '',
  useGroups: () => ({ groups: [] }),
  useEntries: () => ({ entries: [] }),
  useEntryState: () => ({ entry: undefined, state: 'missing' }),
}));

jest.setTimeout(60000);

const yesterday = addDays(today(), -1);
const shown = (d: string) => d.split('-').reverse().join('/');

let screen: ReactTestRenderer;
const open = () =>
  act(async () => {
    screen = create(
      <DemoBook.Provider value={freshBook()}>
        <Add navigation={{ addListener: () => () => {}, goBack() {} } as never} route={{ params: { receipt: 'file:///shot.jpg' } } as never} />
      </DemoBook.Provider>,
    );
  });
const press = (name: string, how: 'onPress' | 'onLongPress' = 'onPress') =>
  act(async () => {
    screen.root.findAll((n) => (n.props.accessibilityLabel ?? n.props.title) === name && n.props[how])[0].props[how]();
  });
const day = (d: string) => act(async () => screen.root.findByType(DateSheet).props.onPick(d));
const row = (t: string, y: number, x = 0) => ({ t, p: [x, y, x + t.length * 12, y, x + t.length * 12, y + 20, x, y + 20] });
const KFC = [row('KFC', 0), row(shown(yesterday), 40), row('TOTAL', 80), row('950.00', 80, 300)];
const read = (lines = KFC) => act(async () => mockScans.shift()!.done({ path: '/photos/kfc.jpg', lines }));
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const labels = () => screen.root.findAll((n) => typeof n.type === 'string' && !!n.props.accessibilityLabel).map((n) => String(n.props.accessibilityLabel));
const texts = () => screen.root.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));
const kinds = () => screen.root.findByType(Segments);
const amount = () => labels().find((l) => l.startsWith('Amount'));
const note = () => screen.root.findAll((n) => (n.type as unknown) === 'TextInput').map((n) => n.props.value)[0];
const date = () => labels().find((l) => l.startsWith('Date'));

beforeEach(async () => {
  mockScans.length = 0;
  mockDelete.mockClear();
  await open();
});
afterEach(() => act(async () => screen.unmount()));

test('a receipt fills the form', async () => {
  expect(mockScans[0].photo).toBe('file:///shot.jpg');
  expect(texts()).toContain('Reading the receipt');
  await read();
  expect(texts()).toContain('New entry');
  expect(amount()).toBe('Amount 950 rupees');
  expect(date()).toContain(shown(yesterday));
  expect(texts()).toContain('Food');
  expect(note()).toBe('KFC');
  expect(mockDelete).not.toHaveBeenCalled();
});

test('what is set by hand while it is read stays', async () => {
  await press('7');
  await press('5');
  await read();
  expect(amount()).toBe('Amount 75 rupees');
  expect(date()).toContain(shown(yesterday));
});

test('a kind chosen while it is read stays, with a category of that kind', async () => {
  await act(async () => kinds().props.onChange('income'));
  await read();
  expect(kinds().props.value).toBe('income');
  // Not Food, which is for expenses.
  expect(texts()).toContain('Salary');
  expect(texts()).not.toContain('Food');
});

test('a photo with nothing to read on it is kept, and one that cannot be opened is not', async () => {
  await read([]);
  expect(texts()).toContain('New entry');
  expect(amount()).toBe('Amount 0 rupees');
  expect(mockDelete).not.toHaveBeenCalled();
  await act(async () => screen.unmount());
  mockDelete.mockClear();
  await open();
  await act(async () => mockScans.shift()!.fail());
  expect(texts()).toContain('New entry');
  expect(mockDelete).not.toHaveBeenCalled();
});

test('the screen is closed while it is read: the photo goes', async () => {
  await act(async () => screen.unmount());
  await read();
  expect(mockDelete.mock.calls).toEqual([['/photos/kfc.jpg']]);
  await open();
});

test.each(['onPress', 'onLongPress'] as const)('the entry is saved (%s) while it is read: the photo goes, and the next entry is empty', async (how) => {
  await press('5');
  await press('Save', how);
  if (how === 'onLongPress') expect(amount()).toBe('Amount 0 rupees');
  await read();
  expect(mockDelete.mock.calls).toEqual([['/photos/kfc.jpg']]);
  if (how === 'onLongPress') {
    expect(amount()).toBe('Amount 0 rupees');
    expect(date()).toContain(shown(today()));
  }
  await wait(650);
});

test('hold Save: a day set by hand stays for the next entry, a day from the receipt does not', async () => {
  await read();
  await press('Save', 'onLongPress');
  expect(amount()).toBe('Amount 0 rupees');
  expect(date()).toContain(shown(today()));
  await wait(650);
  const early = addDays(today(), -9);
  await press(date()!);
  await day(early);
  await press('5');
  await press('Save', 'onLongPress');
  expect(date()).toContain(shown(early));
  await wait(650);
});
