// A plain .xlsx with one sheet of entries. An .xlsx is a zip of XML files;
// this builds the XML and the native side zips it.
import type { Book } from './model';
import { sortTxns, statAmount } from './calc';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    // A lone half of a surrogate pair is not a character XML can hold.
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');

const col = (i: number) => String.fromCharCode(65 + i);

/** Excel's day number for a YYYY-MM-DD date (days since 30 Dec 1899). */
function excelDay(d: string): number {
  return Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000);
}

function cell(ref: string, v: string | number, style?: number): string {
  const s = style ? ` s="${style}"` : '';
  if (typeof v === 'number') return `<c r="${ref}"${s}><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

export function buildXlsx(book: Book): Record<string, string> {
  const cats = new Map(book.cats.map((c) => [c.id, c.name]));
  const accounts = new Map(book.accounts.map((a) => [a.id, a.name]));
  const head = ['Date', 'Type', 'Category', 'Account', 'To account', 'Note', 'Amount', 'Your share', 'Group', 'Place', 'Description'];
  const rows: string[] = [];
  rows.push(`<row r="1">${head.map((h, i) => cell(`${col(i)}1`, h, 1)).join('')}</row>`);
  sortTxns(book.txns).forEach((t, n) => {
    const r = n + 2;
    const type = t.adjust
      ? t.kind === 'income'
        ? 'Adjustment, added'
        : 'Adjustment, taken out'
      : t.kind === 'expense'
        ? t.savings
          ? 'Expense, from savings'
          : 'Expense'
        : t.kind === 'income'
          ? 'Income'
          : 'Transfer';
    const values: Array<string | number> = [
      excelDay(t.date),
      type,
      t.kind === 'transfer' ? '' : cats.get(t.cat ?? '') ?? '',
      accounts.get(t.account) ?? '',
      t.to ? accounts.get(t.to) ?? '' : '',
      t.note,
      // Adjustments that take money out are negative, so the direction survives.
      (t.adjust && t.kind === 'expense' ? -t.amount : t.amount) / 100,
      t.split ? statAmount(t) / 100 : '',
      t.split?.group ?? '',
      t.place ? t.place.name ?? `${t.place.lat}, ${t.place.lng}` : '',
      // Last, so every older column keeps its letter.
      t.desc ?? '',
    ];
    rows.push(
      `<row r="${r}">${values
        .map((v, i) => (v === '' ? '' : cell(`${col(i)}${r}`, v, i === 0 ? 3 : typeof v === 'number' ? 2 : 0)))
        .join('')}</row>`,
    );
  });

  const sheet =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="5" width="14" customWidth="1"/>' +
    '<col min="6" max="6" width="32" customWidth="1"/><col min="7" max="8" width="13" customWidth="1"/><col min="9" max="9" width="16" customWidth="1"/></cols>' +
    `<sheetData>${rows.join('')}</sheetData></worksheet>`;

  return {
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>',
    'xl/workbook.xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="Entries" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>',
    'xl/styles.xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/></numFmts>' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
      '</styleSheet>',
    'xl/worksheets/sheet1.xml': sheet,
  };
}
