// Notes you wrote before, offered while you type a new one (as Money Manager does),
// so "Lunch at office" is a tap, not twelve letters every day.
import type { Kind, Txn } from './model';

export interface NoteHint {
  note: string;
  /** The category you used most with it, if any. */
  cat?: string;
}

interface Entry {
  note: string;
  n: number;
  last: number;
  cats: Map<string, number>;
}

/** Every note used with this kind of entry, once each: built once per screen, not per letter. */
export function noteIndex(txns: Txn[], kind: Kind): Map<string, Entry> {
  const by = new Map<string, Entry>();
  for (const t of txns) {
    if (t.kind !== kind || t.adjust) continue;
    const note = t.note.trim();
    if (!note) continue;
    const key = note.toLowerCase();
    let e = by.get(key);
    if (!e) by.set(key, (e = { note, n: 0, last: -1, cats: new Map() }));
    e.n += 1;
    // Written the way you wrote it last.
    if (t.created >= e.last) {
      e.last = t.created;
      e.note = note;
    }
    if (t.cat) e.cats.set(t.cat, (e.cats.get(t.cat) ?? 0) + 1);
  }
  return by;
}

/**
 * The notes that start like what is typed, or have a word that does ("off" finds
 * "Lunch at office"), the ones that start with it first, then the most used, then
 * the latest. What is typed already in full is not offered again.
 */
export function noteHints(index: Map<string, Entry>, typed: string, limit = 4): NoteHint[] {
  const q = typed.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return [];
  const found: Array<{ e: Entry; rank: number }> = [];
  for (const [key, e] of index) {
    if (key === q) continue;
    if (key.startsWith(q)) found.push({ e, rank: 0 });
    else if (key.split(/\s+/).some((w) => w.startsWith(q))) found.push({ e, rank: 1 });
  }
  found.sort((a, b) => a.rank - b.rank || b.e.n - a.e.n || b.e.last - a.e.last);
  return found.slice(0, limit).map(({ e }) => {
    let cat: string | undefined;
    let most = 0;
    for (const [c, n] of e.cats) {
      if (n > most) {
        most = n;
        cat = c;
      }
    }
    return cat ? { note: e.note, cat } : { note: e.note };
  });
}
