// Typing an amount: digits and a sum, on the Add screen and in the calculator.
// × and ÷ come before + and −, as on any calculator: 100 + 50 × 2 is 200.
export type Key =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '00'
  | '.'
  | '+'
  | '-'
  | '*'
  | '/'
  | 'del'
  | 'ac'
  | '=';

const MAX_WHOLE = 9; // up to Rs 999,999,999 per number
/** The largest total an entry can hold: Rs 999,999,999.99. */
export const MAX_TOTAL = 99_999_999_999;

const OP = /[+\-*/]/;
const TRAILING_OP = /[+\-*/]$/;

/** "850+120-50" -> paisa. A trailing operator is ignored. null if not a sum, over the limit, or a division by zero. */
export function evalExpr(expr: string): number | null {
  const v = rawSum(expr);
  return v === null || Math.abs(v) > MAX_TOTAL ? null : v;
}

/** True when the sum divides by zero somewhere: the one sum the keys can type that has no answer. */
export function dividesByZero(expr: string): boolean {
  return /\/0*\.?0*(?=[+\-*/]|$)/.test(expr.replace(TRAILING_OP, ''));
}

function rawSum(expr: string): number | null {
  let e = expr.replace(TRAILING_OP, '');
  const neg = e.startsWith('-');
  if (neg) e = e.slice(1);
  if (!e) return null;
  // Numbers at even places, operators between them.
  const parts = e.split(/([+\-*/])/);
  const nums: number[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const num = parts[i];
    if (!/^\d*\.?\d{0,2}$/.test(num) || num === '' || num === '.') return null;
    const [w, f = ''] = num.split('.');
    nums.push(parseInt(w || '0', 10) * 100 + parseInt((f + '00').slice(0, 2), 10));
  }
  if (neg) nums[0] = -nums[0];
  // Paisa as a float until the end, so 10 ÷ 3 × 3 is 10 and not 9.99.
  let total = 0;
  let term = nums[0];
  for (let i = 1; i < parts.length; i += 2) {
    const n = nums[(i + 1) / 2];
    const op = parts[i];
    if (op === '*') term = (term * n) / 100;
    else if (op === '/') {
      if (n === 0) return null;
      term = (term * 100) / n;
    } else {
      total += term;
      term = op === '-' ? -n : n;
    }
  }
  total += term;
  const r = Math.sign(total) * Math.round(Math.abs(total));
  return Number.isFinite(r) ? r + 0 : null; // + 0 turns -0 into 0
}

/** Paisa -> what the keys would type: 155000 -> "1550", 1250 -> "12.5", -5 -> "-0.05". */
export function toKeys(paisa: number): string {
  const a = Math.abs(paisa);
  const f = a % 100;
  const frac = f ? `.${String(f).padStart(2, '0')}`.replace(/0$/, '') : '';
  return `${paisa < 0 ? '-' : ''}${Math.floor(a / 100)}${frac}`;
}

/** The expression after a key press. A key that would take the total over the limit does nothing. */
export function pressKey(expr: string, k: Key): string {
  if (k === 'ac') return '';
  if (k === '=') {
    const v = evalExpr(expr);
    return v === null ? expr : toKeys(v);
  }
  const out = typeKey(expr, k);
  const v = rawSum(out);
  return v !== null && Math.abs(v) > MAX_TOTAL ? expr : out;
}

function typeKey(expr: string, k: Key): string {
  const lastNum = expr.split(OP).pop() ?? '';
  const lastIsOp = TRAILING_OP.test(expr);
  if (k === 'del') {
    const out = expr.slice(0, -1);
    return out === '-' ? '' : out;
  }
  if (k === '00') return typeKey(typeKey(expr, '0'), '0');
  if (k === '+' || k === '-' || k === '*' || k === '/') {
    if (!expr || expr === '-') return expr;
    return lastIsOp ? expr.slice(0, -1) + k : expr + k;
  }
  if (k === '.') {
    if (lastNum.includes('.')) return expr;
    return expr + (lastNum === '' ? '0.' : '.');
  }
  if (k === 'ac' || k === '=') return expr;
  if (lastNum.includes('.')) {
    if (lastNum.split('.')[1].length >= 2) return expr;
    return expr + k;
  }
  if (lastNum === '0') return expr.slice(0, -1) + k; // no leading zeros
  if (lastNum.length >= MAX_WHOLE) return expr;
  return expr + k;
}

/** True when the expression is a sum and not one number. */
export function hasOp(expr: string): boolean {
  return /\d[+\-*/]\d/.test(expr);
}

/** "1200+50*2" -> "1,200 + 50 × 2", with real minus, times and divide signs. */
export function showExpr(expr: string): string {
  if (!expr) return '0';
  const neg = expr.startsWith('-');
  const body = neg ? expr.slice(1) : expr;
  return (
    (neg ? '−' : '') +
    body
      .split(/([+\-*/])/)
      .map((tok) => {
        if (tok === '+') return ' + ';
        if (tok === '-') return ' − ';
        if (tok === '*') return ' × ';
        if (tok === '/') return ' ÷ ';
        const [w, f] = tok.split('.');
        const ww = w ? Number(w).toLocaleString('en-US') : w;
        return f !== undefined ? `${ww || '0'}.${f}` : ww;
      })
      .join('')
  );
}
