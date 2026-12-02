// Edge cases for the .xlsx export (buildXlsx in src/book/export.ts).
// Every XML part is parsed by a small strict XML 1.0 reader below, so a part that
// Excel would refuse to open fails here.
import { buildXlsx } from '../src/book/export';
import { sortTxns } from '../src/book/calc';
import { freshBook, type Book, type Txn } from '../src/book/model';

// ---------------------------------------------------------------- a tiny strict XML reader

interface El {
  name: string;
  attrs: Record<string, string>;
  kids: Array<El | string>;
}

const ENTITY = /&(amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);/g;
const decode = (s: string) =>
  s.replace(ENTITY, (_, e: string) =>
    e === 'amp' ? '&' : e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'quot' ? '"' : e === 'apos' ? "'" : String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)),
  );

/** XML 1.0 Char: #x9 | #xA | #xD | [#x20-#xD7FF] | [#xE000-#xFFFD] | [#x10000-#x10FFFF]. */
function checkChars(xml: string) {
  for (let i = 0; i < xml.length; i++) {
    const c = xml.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = xml.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        i++;
        continue;
      }
      throw new Error(`lone surrogate U+${c.toString(16)} at ${i}`);
    }
    const ok = c === 0x9 || c === 0xa || c === 0xd || (c >= 0x20 && c <= 0xd7ff) || (c >= 0xe000 && c <= 0xfffd);
    if (!ok) throw new Error(`character U+${c.toString(16).padStart(4, '0')} is not allowed in XML, at ${i}`);
  }
}

function parseXml(xml: string): El {
  checkChars(xml);
  let i = 0;
  const decl = /^<\?xml version="1\.0" encoding="UTF-8" standalone="yes"\?>/.exec(xml);
  if (!decl) throw new Error('missing XML declaration');
  i = decl[0].length;
  const fail = (msg: string): never => {
    throw new Error(`${msg} at ${i}: ${JSON.stringify(xml.slice(i, i + 60))}`);
  };
  const text = (s: string) => {
    if (/&(?!(amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);)/.test(s)) fail('bare &');
    if (s.includes(']]>')) fail(']]> in text');
    return decode(s);
  };
  const TAG = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_][\w.:-]*\s*=\s*"[^"<]*")*)\s*(\/?)>/y;
  const ATTR = /\s+([A-Za-z_][\w.:-]*)\s*=\s*"([^"<]*)"/g;
  const stack: El[] = [];
  let root: El | null = null;
  while (i < xml.length) {
    const lt = xml.indexOf('<', i);
    const chunk = xml.slice(i, lt < 0 ? xml.length : lt);
    if (chunk) {
      if (stack.length) stack[stack.length - 1].kids.push(text(chunk));
      else if (chunk.trim()) fail('text outside the root');
    }
    if (lt < 0) break;
    i = lt;
    TAG.lastIndex = i;
    const m = TAG.exec(xml);
    if (!m) fail('malformed tag');
    const [whole, close, name, attrText, selfClose] = m!;
    if (close) {
      if (attrText || selfClose) fail('attributes on an end tag');
      const top = stack.pop();
      if (!top || top.name !== name) fail(`</${name}> does not close <${top?.name}>`);
    } else {
      const attrs: Record<string, string> = {};
      for (const a of attrText.matchAll(ATTR)) {
        if (a[1] in attrs) fail(`duplicate attribute ${a[1]}`);
        attrs[a[1]] = text(a[2]);
      }
      const el: El = { name, attrs, kids: [] };
      if (stack.length) stack[stack.length - 1].kids.push(el);
      else if (root) fail('second root element');
      else root = el;
      if (!selfClose) stack.push(el);
    }
    i += whole.length;
  }
  if (stack.length) throw new Error(`unclosed <${stack[stack.length - 1].name}>`);
  if (!root) throw new Error('no root element');
  return root;
}

const all = (el: El, name: string): El[] =>
  el.kids.flatMap((k) => (typeof k === 'string' ? [] : [...(k.name === name ? [k] : []), ...all(k, name)]));
const textOf = (el: El): string => el.kids.map((k) => (typeof k === 'string' ? k : textOf(k))).join('');

/** The sheet as rows of { ref: { t, s, text } }. */
function sheetRows(files: Record<string, string>) {
  const doc = parseXml(files['xl/worksheets/sheet1.xml']);
  return all(doc, 'row').map((row) => ({
    r: row.attrs.r,
    cells: all(row, 'c').map((c) => ({ ref: c.attrs.r, t: c.attrs.t, s: c.attrs.s, text: textOf(c) })),
  }));
}

// ---------------------------------------------------------------- books

let n = 0;
const t = (p: Partial<Txn> & Pick<Txn, 'kind' | 'amount' | 'date'>): Txn => ({
  id: `t${++n}`,
  account: 'a-cash',
  note: '',
  created: n,
  ...p,
});

const bookWith = (txns: Txn[], patch: Partial<Book> = {}): Book => ({ ...freshBook(), txns, ...patch });

const mixed = () =>
  bookWith([
    t({ kind: 'expense', amount: 85000, date: '2026-11-30', cat: 'e0', note: 'Lunch' }),
    t({ kind: 'income', amount: 3500000, date: '2026-11-25', account: 'a-bank', cat: 'i0' }),
    t({ kind: 'transfer', amount: 2000000, date: '2026-11-26', account: 'a-bank', to: 'a-cash', note: 'ATM' }),
    t({ kind: 'expense', amount: 360000, date: '2026-11-27', account: 'a-bank', cat: 'e1', split: { gid: 'G', eid: 'E', group: 'Flat', share: 0 } }),
    t({ kind: 'income', amount: 5000, date: '2026-11-27', adjust: true }),
    t({ kind: 'expense', amount: 99999999999, date: '2027-01-01', cat: 'gone', account: 'gone' }),
  ]);

const HEAD = ['Date', 'Type', 'Category', 'Account', 'To account', 'Note', 'Amount', 'Your share', 'Group', 'Place', 'Description'];

describe('every part is well-formed XML', () => {
  test.each([
    ['an empty book', () => freshBook()],
    ['a mixed book', mixed],
  ])('%s', (_, make) => {
    const files = buildXlsx(make());
    expect(Object.keys(files).sort()).toEqual(
      ['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml'].sort(),
    );
    for (const [name, xml] of Object.entries(files)) {
      expect(() => parseXml(xml)).not.toThrow();
      expect(name && parseXml(xml).name).toBeTruthy();
    }
  });

  test('parts point at parts that exist; style counts match their lists', () => {
    const files = buildXlsx(mixed());
    const types = parseXml(files['[Content_Types].xml']);
    for (const o of all(types, 'Override')) expect(files[o.attrs.PartName.slice(1)]).toBeDefined();
    const rels = parseXml(files['xl/_rels/workbook.xml.rels']);
    for (const r of all(rels, 'Relationship')) expect(files[`xl/${r.attrs.Target}`]).toBeDefined();
    expect(files[all(parseXml(files['_rels/.rels']), 'Relationship')[0].attrs.Target]).toBeDefined();
    const styles = parseXml(files['xl/styles.xml']);
    for (const [list, item] of [['numFmts', 'numFmt'], ['fonts', 'font'], ['fills', 'fill'], ['borders', 'border'], ['cellStyleXfs', 'xf'], ['cellXfs', 'xf']]) {
      const el = all(styles, list)[0];
      expect(el.kids.filter((k) => typeof k !== 'string' && k.name === item)).toHaveLength(+el.attrs.count);
    }
  });
});

describe('the sheet', () => {
  test('a bold header row with the eleven column names', () => {
    const [head] = sheetRows(buildXlsx(freshBook()));
    expect(head.r).toBe('1');
    expect(head.cells.map((c) => c.ref)).toEqual(['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1', 'I1', 'J1', 'K1']);
    expect(head.cells.map((c) => c.text)).toEqual(HEAD);
    expect(head.cells.every((c) => c.t === 'inlineStr' && c.s === '1')).toBe(true);
  });

  test('one row per entry plus the header, numbered in order, cells in their own row', () => {
    const book = mixed();
    const rows = sheetRows(buildXlsx(book));
    expect(rows).toHaveLength(book.txns.length + 1);
    rows.forEach((row, i) => {
      expect(row.r).toBe(String(i + 1));
      for (const c of row.cells) expect(c.ref).toMatch(new RegExp(`^[A-K]${i + 1}$`));
    });
  });

  test('rows are newest first, the same order as the app', () => {
    const book = mixed();
    const dates = sheetRows(buildXlsx(book))
      .slice(1)
      .map((r) => r.cells.find((c) => c.ref.startsWith('A'))!.text);
    // Dates are Excel day numbers (days since 30 Dec 1899), shown as yyyy-mm-dd.
    const serial = (d: string) => String(Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000));
    expect(dates).toEqual(sortTxns(book.txns).map((x) => serial(x.date)));
  });

  test('types, names, and empty cells left out', () => {
    const rows = sheetRows(buildXlsx(mixed())).slice(1);
    const byCol = (row: (typeof rows)[number]) => Object.fromEntries(row.cells.map((c) => [c.ref.replace(/\d+/, ''), c.text]));
    expect(rows.map((r) => byCol(r).B)).toEqual(['Expense', 'Expense', 'Adjustment, added', 'Expense', 'Transfer', 'Income']);
    expect(byCol(rows[0])).toEqual({ A: '46388', B: 'Expense', G: '999999999.99' }); // unknown account and category: no cell
    expect(byCol(rows[4])).toEqual({ A: '46352', B: 'Transfer', D: 'Bank', E: 'Cash', F: 'ATM', G: '20000' });
    expect(byCol(rows[3])).toMatchObject({ C: 'Groceries', H: '0', I: 'Flat' }); // a split you were not part of: share 0, not blank
  });

  test('amounts are number cells that read back to the exact paisa', () => {
    const amounts = [...Array.from({ length: 3000 }, (_, i) => i + 1), 4035, 1005, 12345, 100000, 123456789, 99999999999, 99999999990];
    const book = bookWith(amounts.map((amount) => t({ kind: 'expense', amount, date: '2026-11-01' })));
    const bad: string[] = [];
    for (const row of sheetRows(buildXlsx(book)).slice(1)) {
      const g = row.cells.find((c) => c.ref.startsWith('G'))!;
      if (g.t !== undefined || g.s !== '2' || !/^\d+(\.\d{1,2})?$/.test(g.text)) bad.push(`${g.ref} t=${g.t} s=${g.s} ${g.text}`);
      const created = amounts[book.txns.length - +row.r + 1]; // newest first: created order reversed
      if (Math.round(parseFloat(g.text) * 100) !== created) bad.push(`${g.ref} ${g.text} != ${created}`);
    }
    expect(bad).toEqual([]);
  });

  test('notes and names with & < > " \' and control characters are escaped, control characters dropped', () => {
    const note = 'Tom & Jerry <b>"5"</b> \'x\' > 3 ]]> &amp; tab\there\nline\rcr \u0000\u0001\u0008\u000b\u000c\u000e\u001f end é اردو 😀';
    const book = bookWith([t({ kind: 'expense', amount: 100, date: '2026-11-30', cat: 'c', account: 'a', note, split: { gid: 'G', eid: 'E', group: '<Flat & "co">', share: 50 } })], {
      accounts: [{ id: 'a', name: 'A&B <Bank>', group: 'bank', start: 0 }],
      cats: [{ id: 'c', name: 'Food & "Drinks"', kind: 'expense' }],
    });
    const files = buildXlsx(book);
    expect(() => parseXml(files['xl/worksheets/sheet1.xml'])).not.toThrow();
    const row = sheetRows(files)[1];
    const text = (col: string) => row.cells.find((c) => c.ref === `${col}2`)!.text;
    expect(text('F')).toBe(note.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''));
    expect(text('D')).toBe('A&B <Bank>');
    expect(text('C')).toBe('Food & "Drinks"');
    expect(text('I')).toBe('<Flat & "co">');
    expect(text('H')).toBe('0.5');
  });

  // BUG: esc() strips C0 control characters but not U+FFFE / U+FFFF, which are not
  // XML 1.0 characters either. They survive UTF-8 encoding, so the sheet part is not
  // well-formed and Excel reports the file as damaged.
  test('a note with U+FFFE or U+FFFF still exports well-formed XML', () => {
    const files = buildXlsx(bookWith([t({ kind: 'expense', amount: 100, date: '2026-11-30', note: 'bad ￿ and ￾' })]));
    expect(() => parseXml(files['xl/worksheets/sheet1.xml'])).not.toThrow();
  });
});
