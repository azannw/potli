import { whenLabel } from '../src/book/calc';

const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).getTime();

describe('whenLabel: the day and time on an entry form', () => {
  const now = '2026-12-02';

  it('shows the date with the time it was made, never "Today"', () => {
    expect(whenLabel('2026-12-02', at(2026, 12, 2, 23, 27), now)).toBe('2 Dec, 11:27 pm');
  });

  it('shows yesterday as its date too', () => {
    expect(whenLabel('2026-12-01', at(2026, 12, 1, 9, 5), now)).toBe('1 Dec, 9:05 am');
  });

  it('leaves the time out when the day was changed to another day', () => {
    expect(whenLabel('2026-11-28', at(2026, 12, 2, 23, 27), now)).toBe('28 Nov');
  });

  it('leaves the time out when there is none', () => {
    expect(whenLabel('2026-12-02', undefined, now)).toBe('2 Dec');
  });

  it('a new entry on a picked day shows the time now', () => {
    expect(whenLabel('2026-11-28', at(2026, 12, 2, 23, 27), now, true)).toBe('28 Nov, 11:27 pm');
  });

  it('adds the year for another year', () => {
    expect(whenLabel('2025-12-31', undefined, now)).toBe('31 Dec 2025');
  });
});
