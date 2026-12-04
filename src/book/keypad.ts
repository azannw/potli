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

// ---------------------------------------------------------------- the full calculator
// Opened from the calculator key: + − × ÷, % and brackets. A percent after + or −
// is of what comes before it, as on a phone's calculator: 1,500 − 10% is 1,350.

export type CalcKey = Key | '%' | '()' | '(' | ')';

const isDigit = (c: string) => c >= '0' && c <= '9';

/** Rupees, or null when the sum cannot be read. Brackets left open are closed. */
function readCalc(src: string): number | null {
  let e = src;
  // An ending that is not finished yet (an operator, an open bracket) is left out.
  while (/[+\-*/(]$/.test(e)) e = e.slice(0, -1);
  if (!e) return null;
  const open = (e.match(/\(/g)?.length ?? 0) - (e.match(/\)/g)?.length ?? 0);
  if (open < 0) return null;
  e += ')'.repeat(open);
  let i = 0;
  let bad = false;
  const peek = () => e[i];
  const num = (): number => {
    const m = /^\d*\.?\d*/.exec(e.slice(i))?.[0] ?? '';
    if (!m || m === '.') {
      bad = true;
      return 0;
    }
    i += m.length;
    return parseFloat(m);
  };
  const primary = (): number => {
    if (peek() === '(') {
      i++;
      const v = sum();
      if (peek() === ')') i++;
      else bad = true;
      return v;
    }
    if (peek() === '-') {
      i++;
      return -primary();
    }
    return num();
  };
  const factor = (): { v: number; pct: boolean } => {
    const v = primary();
    if (peek() === '%') {
      i++;
      return { v: v / 100, pct: true };
    }
    return { v, pct: false };
  };
  const term = (): { v: number; pct: boolean } => {
    const f = factor();
    let v = f.v;
    let pct = f.pct;
    while (peek() === '*' || peek() === '/') {
      const op = e[i++];
      const g = factor();
      if (op === '*') v *= g.v;
      else if (g.v === 0) bad = true;
      else v /= g.v;
      pct = false;
    }
    return { v, pct };
  };
  const sum = (): number => {
    let v = term().v;
    while (peek() === '+' || peek() === '-') {
      const op = e[i++];
      const t = term();
      const w = t.pct ? v * t.v : t.v;
      v = op === '+' ? v + w : v - w;
    }
    return v;
  };
  const v = sum();
  return bad || i !== e.length || !Number.isFinite(v) ? null : v;
}

/** A full-calculator sum in paisa; null if there is none, it divides by zero, or it is over the limit. */
export function calcValue(expr: string): number | null {
  const v = readCalc(expr);
  if (v === null) return null;
  const r = Math.sign(v) * Math.round(Math.abs(v) * 100);
  return Math.abs(r) > MAX_TOTAL ? null : r + 0;
}

/** The full calculator's sum after a key press. */
export function pressCalc(expr: string, k: CalcKey): string {
  if (k === 'ac') return '';
  if (k === 'del') return expr.slice(0, -1);
  if (k === '=') {
    const v = calcValue(expr);
    return v === null ? expr : toKeys(v);
  }
  const last = expr.slice(-1);
  const lastNum = /[\d.]*$/.exec(expr)?.[0] ?? '';
  const afterValue = isDigit(last) || last === ')' || last === '%' || last === '.';
  if (k === '()') {
    const open = (expr.match(/\(/g)?.length ?? 0) - (expr.match(/\)/g)?.length ?? 0);
    if (open > 0 && afterValue) return expr + ')';
    return expr + (afterValue ? '*(' : '(');
  }
  if (k === '(') return expr + (afterValue ? '*(' : '(');
  if (k === ')') {
    const open = (expr.match(/\(/g)?.length ?? 0) - (expr.match(/\)/g)?.length ?? 0);
    return open > 0 && afterValue ? expr + ')' : expr;
  }
  if (k === '%') return afterValue && last !== '%' ? expr + '%' : expr;
  if (k === '+' || k === '*' || k === '/') {
    const base = expr.replace(/[+\-*/]+$/, '');
    if (!base || base.endsWith('(')) return expr;
    return base + k;
  }
  if (k === '-') {
    if (last === '-') return expr;
    if (last === '+') return expr.slice(0, -1) + '-';
    return expr + '-';
  }
  // A digit after ")" or "%" multiplies: "(2+3)4" is "(2+3)×4".
  const head = last === ')' || last === '%' ? `${expr}*` : expr;
  if (k === '00') return pressCalc(pressCalc(head, '0'), '0');
  if (k === '.') {
    if (lastNum.includes('.') && head === expr) return expr;
    return head + (head === expr && lastNum !== '' ? '.' : '0.');
  }
  if (head !== expr) return head + k;
  if (lastNum.includes('.')) return lastNum.split('.')[1].length >= 2 ? expr : expr + k;
  if (lastNum === '0') return expr.slice(0, -1) + k;
  if (lastNum.length >= MAX_WHOLE) return expr;
  return expr + k;
}

/** "1500-10%" -> "1,500 − 10%", with real signs. */
export function showCalc(expr: string): string {
  if (!expr) return '0';
  return expr
    .replace(/\d+(?:\.\d*)?/g, (m) => {
      const [w, f] = m.split('.');
      return Number(w).toLocaleString('en-US') + (f !== undefined ? `.${f}` : '');
    })
    .replace(/[+*/]|(?<=[\d)%.])-/g, (op) => (op === '+' ? ' + ' : op === '*' ? ' × ' : op === '/' ? ' ÷ ' : ' − '))
    .replace(/-/g, '−');
}
