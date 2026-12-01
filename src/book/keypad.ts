// The Add screen's keypad: typing an amount, with + and − for quick sums.
export type Key = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | '+' | '-' | 'del';

const MAX_WHOLE = 9; // up to Rs 999,999,999 per number
/** The largest total an entry can hold: Rs 999,999,999.99. */
export const MAX_TOTAL = 99_999_999_999;

/** "850+120-50" -> paisa. A trailing operator is ignored. null if not a sum or over the limit. */
export function evalExpr(expr: string): number | null {
  const v = rawSum(expr);
  return v === null || Math.abs(v) > MAX_TOTAL ? null : v;
}

function rawSum(expr: string): number | null {
  const e = expr.replace(/[+-]$/, '');
  if (!e) return null;
  let total = 0;
  for (const p of e.split(/(?=[+-])/)) {
    const sign = p[0] === '-' ? -1 : 1;
    const num = p.replace(/^[+-]/, '');
    if (!/^\d*\.?\d{0,2}$/.test(num) || num === '' || num === '.') return null;
    const [w, f = ''] = num.split('.');
    total += sign * (parseInt(w || '0', 10) * 100 + parseInt((f + '00').slice(0, 2), 10));
  }
  return total;
}

/** The expression after a key press. A key that would take the total over the limit does nothing. */
export function pressKey(expr: string, k: Key): string {
  const out = typeKey(expr, k);
  const v = rawSum(out);
  return v !== null && Math.abs(v) > MAX_TOTAL ? expr : out;
}

function typeKey(expr: string, k: Key): string {
  const lastNum = expr.split(/[+-]/).pop() ?? '';
  const lastIsOp = /[+-]$/.test(expr);
  if (k === 'del') return expr.slice(0, -1);
  if (k === '+' || k === '-') {
    if (!expr) return expr;
    return lastIsOp ? expr.slice(0, -1) + k : expr + k;
  }
  if (k === '.') {
    if (lastNum.includes('.')) return expr;
    return expr + (lastNum === '' ? '0.' : '.');
  }
  if (lastNum.includes('.')) {
    if (lastNum.split('.')[1].length >= 2) return expr;
    return expr + k;
  }
  if (lastNum === '0') return expr.slice(0, -1) + k; // no leading zeros
  if (lastNum.length >= MAX_WHOLE) return expr;
  return expr + k;
}

/** "1200+50" -> "1,200 + 50", with a real minus sign. */
export function showExpr(expr: string): string {
  if (!expr) return '0';
  return expr
    .split(/([+-])/)
    .map((tok) => {
      if (tok === '+') return ' + ';
      if (tok === '-') return ' \u2212 ';
      const [w, f] = tok.split('.');
      const ww = w ? Number(w).toLocaleString('en-US') : w;
      return f !== undefined ? `${ww || '0'}.${f}` : ww;
    })
    .join('');
}
