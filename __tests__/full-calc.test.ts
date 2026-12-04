// The full calculator behind the calculator key: × ÷ %, brackets, and how it is typed.
import { calcValue, pressCalc, showCalc, type CalcKey } from '../src/book/keypad';

const type = (keys: string, from = '') =>
  keys.split(' ').reduce((e, k) => pressCalc(e, (k === 'x' ? '*' : k) as CalcKey), from);

describe('what a sum comes to (paisa)', () => {
  test.each([
    ['850+120', 97000],
    ['100+50*2', 20000],
    ['(100+50)*2', 30000],
    ['1500-10%', 135000],
    ['1500+10%', 165000],
    ['200*15%', 3000],
    ['50%', 50],
    ['3600/3', 120000],
    ['10/3*3', 1000],
    ['-500+800', 30000],
    ['2*-3', -600],
    ['1250.5', 125050],
    ['(2+3)*(4+1)', 2500],
  ])('%s', (expr, paisa) => {
    expect(calcValue(expr)).toBe(paisa);
  });

  test('an unfinished ending is left out, open brackets are closed', () => {
    expect(calcValue('850+')).toBe(85000);
    expect(calcValue('(100+50')).toBe(15000);
    expect(calcValue('2*(')).toBe(200);
  });

  test('no answer: nothing, divide by zero, a bracket closed too many times, over the limit', () => {
    expect(calcValue('')).toBeNull();
    expect(calcValue('5/0')).toBeNull();
    expect(calcValue('5/(3-3)')).toBeNull();
    expect(calcValue('5)')).toBeNull();
    expect(calcValue('999999999*999')).toBeNull();
  });
});

describe('typing it', () => {
  test('the bracket key opens, then closes after a number', () => {
    expect(type('() 1 0 0 + 5 0 () x 2')).toBe('(100+50)*2');
  });

  test('separate ( and ) keys: ) only closes an open bracket after a number', () => {
    expect(type('( 1 0 0 + 5 0 ) x 2')).toBe('(100+50)*2');
    expect(type('5 )')).toBe('5');
    expect(type('( )')).toBe('(');
    expect(type('2 ( 3')).toBe('2*(3');
  });

  test('a number after a bracket or % multiplies', () => {
    expect(type('() 2 + 3 () 4')).toBe('(2+3)*4');
    expect(type('5 0 % 2')).toBe('50%*2');
  });

  test('a second operator replaces the first; minus after × is a negative number', () => {
    expect(type('5 + x 2')).toBe('5*2');
    expect(type('5 x - 3')).toBe('5*-3');
    expect(type('5 x - + 3')).toBe('5+3');
  });

  test('no operator first, no second point, no third decimal', () => {
    expect(type('x 5')).toBe('5');
    expect(type('1 . 5 .')).toBe('1.5');
    expect(type('1 . 2 5 9')).toBe('1.25');
    expect(type('.')).toBe('0.');
  });

  test('% only after a number, once', () => {
    expect(type('%')).toBe('');
    expect(type('1 0 % %')).toBe('10%');
  });

  test('= turns the sum into its answer; it starts from the amount on the keys', () => {
    expect(type('x 2 =', '850+120')).toBe('1090');
    expect(type('() 8 5 0 + 1 2 0 () x 2 =')).toBe('1940');
    expect(type('- 1 0 % =', '1500')).toBe('1350');
  });

  test('00, delete and clear', () => {
    expect(type('5 00')).toBe('500');
    expect(type('5 0 0 del')).toBe('50');
    expect(type('5 0 0 ac')).toBe('');
  });

  test('shown with real signs and commas', () => {
    expect(showCalc('1500-10%')).toBe('1,500 − 10%');
    expect(showCalc('(2500+1200)*2')).toBe('(2,500 + 1,200) × 2');
    expect(showCalc('5*-3')).toBe('5 × −3');
    expect(showCalc('')).toBe('0');
  });
});
