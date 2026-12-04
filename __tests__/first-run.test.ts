// First run and updates: the walkthrough flag, the What's new notes.
import { cleanBook } from '../src/book/store';
import { freshBook } from '../src/book/model';
import { NEWS, newsFor } from '../src/news';

const withSettings = (extra: Record<string, unknown>) => cleanBook({ ...freshBook(), settings: { ...freshBook().settings, ...extra } });

describe('first run and updates', () => {
  test('the walkthrough flag and the last What\'s new seen survive a restart', () => {
    const b = withSettings({ guided: true, newsSeen: '1.1.6' });
    expect(b?.settings.guided).toBe(true);
    expect(b?.settings.newsSeen).toBe('1.1.6');
  });

  test('a new install has seen neither', () => {
    const b = cleanBook(freshBook());
    expect(b?.settings.guided).toBeUndefined();
    expect(b?.settings.newsSeen).toBeUndefined();
  });

  test('odd values are dropped', () => {
    const b = withSettings({ guided: 'yes', newsSeen: '<b>1</b>' });
    expect(b?.settings.guided).toBeUndefined();
    expect(b?.settings.newsSeen).toBeUndefined();
  });

  test('notes are newest first, each version once, each with something to say', () => {
    const versions = NEWS.map((n) => n.version);
    expect(new Set(versions).size).toBe(versions.length);
    const num = (v: string) => v.split('.').map(Number).reduce((a, x) => a * 1000 + x, 0);
    expect([...versions].sort((a, b) => num(b) - num(a))).toEqual(versions);
    NEWS.forEach((n) => expect(n.items.length).toBeGreaterThan(0));
    expect(newsFor('0.0.1')).toBeUndefined();
  });
});
