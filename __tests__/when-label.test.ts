import { whenLabel } from '../src/book/calc';

const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).getTime();

describe('whenLabel: the day and time on an entry form', () => {
  const now = '2026-12-02';

  it('shows today with the time it was made', () => {
    expect(whenLabel('2026-12-02', at(2026, 12, 2, 23, 27), now)).toBe('Today, 2 Dec, 11:27 pm');
  });

  it('shows yesterday with its time', () => {
    expect(whenLabel('2026-12-01', at(2026, 12, 1, 9, 5), now)).toBe('Yesterday, 1 Dec, 9:05 am');
  });

  it('leaves the time out when the day was changed to another day', () => {
    expect(whenLabel('2026-11-28', at(2026, 12, 2, 23, 27), now)).toBe('28 Nov');
  });

  it('leaves the time out when there is none', () => {
    expect(whenLabel('2026-12-02', undefined, now)).toBe('Today, 2 Dec');
  });
});
