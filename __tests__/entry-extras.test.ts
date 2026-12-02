// An entry's description and photo survive a save and a restore; a photo path that
// is not in Potli's own photos folder never does (a backup cannot point it elsewhere).
import { cleanBook } from '../src/book/store';
import { freshBook } from '../src/book/model';

const PHOTO = '/data/user/0/com.azannw.split/files/photos/p1796223065000.jpg';

function bookWith(txns: object[]) {
  const b = freshBook();
  return { ...b, txns: txns.map((t, i) => ({ id: `t${i}`, kind: 'expense', amount: 100, date: '2026-12-02', account: b.accounts[0].id, note: 'KFC', created: i, ...t })) };
}

describe('description and photo', () => {
  test('kept, with the description trimmed', () => {
    const out = cleanBook(bookWith([{ desc: '  Lunch with Ali and Sara  ', photo: PHOTO }]))!;
    expect(out.txns[0].desc).toBe('Lunch with Ali and Sara');
    expect(out.txns[0].photo).toBe(PHOTO);
  });

  test('an empty description is not stored at all', () => {
    const out = cleanBook(bookWith([{ desc: '   ' }]))!;
    expect('desc' in out.txns[0]).toBe(false);
  });

  test('a photo outside the photos folder is dropped, the entry is kept', () => {
    const bad = ['/sdcard/Download/x.jpg', '../../files/photos/p1.jpg', '/data/files/photos/p1.png', '/data/files/photos/../secret/p1.jpg', 42];
    const out = cleanBook(bookWith(bad.map((photo) => ({ photo }))))!;
    expect(out.txns).toHaveLength(bad.length);
    expect(out.txns.filter((t) => t.photo)).toEqual([]);
  });
});
