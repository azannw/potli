// PC Manager, the app's side: what each request from the computer does to the book.
import { answerPc, browserName } from '../src/pc';
import { cleanBook } from '../src/book/store';
import { freshBook, type Book, type Txn } from '../src/book/model';

// The same check the app uses, against this test's book.
const checker = (book: Book) => (raw: unknown): Txn | null => {
  const b = cleanBook({ ...book, txns: [raw] });
  return b && b.txns.length === 1 ? b.txns[0] : null;
};

const base = (): Book => ({
  ...freshBook(),
  txns: [
    { id: 't1', kind: 'expense', amount: 98000, date: '2026-12-02', account: 'a-bank', cat: 'e0', note: 'KFC', created: 5, place: { lat: 31.7, lng: 74.0, name: 'Main Market, Lahore' } },
    { id: 't2', kind: 'expense', amount: 90000, date: '2026-12-01', account: 'a-cash', cat: 'e0', note: 'Dinner', created: 4, split: { gid: 'G', eid: 'E', group: 'QA Walk', share: 30000 } },
  ],
});

const req = (method: string, path: string, body?: unknown) => ({ rid: 1, method, path, body: body === undefined ? '' : JSON.stringify(body) });

describe('reading', () => {
  test('the computer gets accounts, categories and entries, not the private settings', () => {
    const b = base();
    const out = answerPc(b, req('GET', '/api/book'), checker(b));
    expect(out.status).toBe(200);
    const body = out.body as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['accounts', 'budget', 'cats', 'settings', 'txns']);
    expect(body.settings).toEqual({ monthStart: 1 });
    expect(out.action).toBeUndefined();
  });
});

describe('adding', () => {
  test('a valid entry is added through the book', () => {
    const b = base();
    const out = answerPc(b, req('POST', '/api/txn', { kind: 'expense', amount: 42000, date: '2026-12-03', account: 'a-bank', cat: 'e1', note: 'Imtiaz' }), checker(b));
    expect(out.status).toBe(200);
    expect(out.action).toEqual({ type: 'add', txn: { kind: 'expense', amount: 42000, date: '2026-12-03', account: 'a-bank', cat: 'e1', note: 'Imtiaz' } });
  });

  test.each([
    ['no amount', { kind: 'expense', date: '2026-12-03', account: 'a-bank' }],
    ['a made-up account', { kind: 'expense', amount: 100, date: '2026-12-03', account: 'nope' }],
    ['a bad date', { kind: 'expense', amount: 100, date: 'yesterday', account: 'a-bank' }],
    ['a transfer to the same account', { kind: 'transfer', amount: 100, date: '2026-12-03', account: 'a-bank', to: 'a-bank' }],
  ])('%s is refused', (_n, body) => {
    const b = base();
    expect(answerPc(b, req('POST', '/api/txn', body), checker(b)).status).toBe(400);
  });

  test('fields the computer may not set are dropped', () => {
    const b = base();
    const out = answerPc(b, req('POST', '/api/txn', { kind: 'income', amount: 100, date: '2026-12-03', account: 'a-bank', cat: 'i0', note: '', repeat: 'r1', auto: 'x', fresh: true }), checker(b));
    expect(out.action).toEqual({ type: 'add', txn: { kind: 'income', amount: 100, date: '2026-12-03', account: 'a-bank', cat: 'i0', note: '' } });
  });

  test('unreadable text is refused', () => {
    const b = base();
    expect(answerPc(b, { rid: 1, method: 'POST', path: '/api/txn', body: '{oops' }, checker(b)).status).toBe(400);
  });
});

describe('changing and deleting', () => {
  test('an edit keeps what the computer cannot see, like the place', () => {
    const b = base();
    const out = answerPc(b, req('PUT', '/api/txn/t1', { amount: 99000, note: 'KFC lunch' }), checker(b));
    expect(out.status).toBe(200);
    expect(out.action).toMatchObject({ type: 'update', txn: { id: 't1', created: 5, amount: 99000, note: 'KFC lunch', place: { name: 'Main Market, Lahore' } } });
  });

  test('delete', () => {
    const b = base();
    expect(answerPc(b, req('DELETE', '/api/txn/t1'), checker(b)).action).toEqual({ type: 'delete', id: 't1' });
  });

  test('an entry shared with a group is changed on the phone only', () => {
    const b = base();
    expect(answerPc(b, req('PUT', '/api/txn/t2', { amount: 1 }), checker(b)).status).toBe(409);
    expect(answerPc(b, req('DELETE', '/api/txn/t2'), checker(b)).status).toBe(409);
  });

  test('a missing entry and an unknown path', () => {
    const b = base();
    expect(answerPc(b, req('DELETE', '/api/txn/nope'), checker(b)).status).toBe(404);
    expect(answerPc(b, req('GET', '/api/secrets'), checker(b)).status).toBe(404);
  });
});

test('the phone names the browser that connected', () => {
  expect(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36')).toBe('Chrome on Windows');
  expect(browserName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('Edge on Windows');
  expect(browserName('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15')).toBe('Safari on a Mac');
});
