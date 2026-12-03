import { finds, readQuery, type Findable } from '../src/book/find';

// Local times, as the phone shows them.
const at = (date: string, hh: number, mm: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm).getTime();
};
const TODAY = '2026-12-03'; // a Thursday
const chai: Findable = { texts: ['Chai and paratha', 'Food', 'Cash'], amounts: [5500], date: '2026-12-03', at: at('2026-12-03', 14, 3) };
const rent: Findable = { texts: ['Hostel rent', 'Rent', 'Meezan'], amounts: [800000], date: '2026-12-01', at: at('2026-12-01', 9, 30) };
const lunch: Findable = { texts: ['Lunch', 'Ali'], amounts: [10800, 3600, 7200], date: '2026-12-02', at: at('2026-12-02', 13, 15) };
const fuel: Findable = { texts: ['Petrol', 'Fuel'], amounts: [123450], date: '2026-11-28', at: at('2026-11-28', 23, 5) };
const may: Findable = { texts: ['May rent top-up', 'Rent'], amounts: [36050], date: '2026-10-07', at: at('2026-10-07', 8, 0) };
const urdu: Findable = { texts: ['چائے', 'Food'], amounts: [3000], date: '2026-12-03' };
const ALL = { chai, rent, lunch, fuel, may, urdu };
const find = (q: string) =>
  Object.entries(ALL)
    .filter(([, f]) => finds(readQuery(q, TODAY), f))
    .map(([k]) => k);

describe('amounts', () => {
  test('the exact figure', () => expect(find('55')).toEqual(['chai']));
  test('what is typed so far is the start of a figure: 36 finds 36 and 360.50', () => expect(find('36')).toEqual(['lunch', 'may']));
  test('your share in a group counts: 36 is your part of a 108 lunch', () => expect(find('36')).toContain('lunch'));
  test('commas, spaces between thousands, paisa', () => {
    expect(find('1,234')).toEqual(['fuel']);
    expect(find('1234.5')).toEqual(['fuel']);
    expect(find('1 234')).toEqual(['fuel']);
    expect(find('8,000')).toEqual(['rent']);
  });
  test('rs and pkr around the figure', () => {
    for (const q of ['rs 55', 'Rs. 55', 'rs55', '55rs', 'PKR 55', '55 rupees', 'Rs 55/-']) expect([q, find(q)]).toEqual([q, ['chai']]);
  });
  test('a figure that is not there finds nothing', () => expect(find('999')).toEqual([]));
});

describe('times', () => {
  test('2:03 pm, written any way', () => {
    for (const q of ['2:03 pm', '2:03pm', '2:03 PM', '2.03pm', '2:03 p.m.', '14:03', '2:03']) expect([q, find(q)]).toEqual([q, ['chai']]);
  });
  test('an hour on its own', () => {
    expect(find('2pm')).toEqual(['chai']);
    expect(find('2 pm')).toEqual(['chai']);
    expect(find('11 pm')).toEqual(['fuel']);
    expect(find('9:30 am')).toEqual(['rent']);
  });
  test('am is not pm', () => expect(find('2:03 am')).toEqual([]));
  test('an entry with no time is never found by a time', () => expect(find('12 am')).toEqual([]));
});

describe('dates and days', () => {
  test('day and month, any order, any spelling', () => {
    for (const q of ['3 dec', 'dec 3', '3 december', '3rd dec', 'December 3rd', '3 dec 2026', '3/12', '03/12/2026', '3-12-26', '3.12.2026', '2026-12-03'])
      expect([q, find(q)]).toEqual([q, ['chai', 'urdu']]);
  });
  test('a month', () => {
    expect(find('november')).toEqual(['fuel']);
    expect(find('nov 2026')).toEqual(['fuel']);
  });
  test('a month name in a note still finds the note', () => expect(find('may')).toEqual(['may']));
  test('a day of the week', () => {
    expect(find('thursday')).toEqual(['chai', 'urdu']);
    expect(find('tue')).toEqual(['rent']);
  });
  test('today and yesterday', () => {
    expect(find('today')).toEqual(['chai', 'urdu']);
    expect(find('yesterday')).toEqual(['lunch']);
  });
  test('a year on its own', () => expect(find('2026')).toHaveLength(6));
  test('3.12 is an amount, not a date', () => expect(find('3.12')).toEqual([]));
});

describe('words, and several things at once', () => {
  test('any part of a note, any case', () => expect(find('PARA')).toEqual(['chai']));
  test('category, account, name', () => {
    expect(find('meezan')).toEqual(['rent']);
    expect(find('ali')).toEqual(['lunch']);
  });
  test('every part must match', () => {
    expect(find('rent 8000')).toEqual(['rent']);
    expect(find('food today')).toEqual(['chai', 'urdu']);
    expect(find('chai 2pm')).toEqual(['chai']);
    expect(find('chai 3pm')).toEqual([]);
    expect(find('dec rent')).toEqual(['rent']);
  });
  test('Urdu is searched as it is', () => expect(find('چائے')).toEqual(['urdu']));
  test('nothing typed finds everything', () => expect(find('   ')).toHaveLength(6));
});
