// The notification's Groups icon: which group it opens, and the settings behind it.
import { groupTarget } from '../src/nav';
import { cleanBook } from '../src/book/store';
import { freshBook } from '../src/book/model';

const flat = { id: 'AQ4A7WLA2', name: 'Flat 4B' };
const office = { id: 'K7Q2MX9PD', name: 'Office Lunch' };
const trip = { id: 'Z3T9WQ2LB', name: 'Murree trip' };

describe('where the Groups icon goes', () => {
  test('one group: that group, even if none was opened yet', () => {
    expect(groupTarget([office])).toBe(office);
    expect(groupTarget([office], 'GONE00000')).toBe(office);
  });

  test('several groups: the one opened last', () => {
    expect(groupTarget([flat, office, trip], office.id)).toBe(office);
  });

  test('several groups and none opened yet: the list', () => {
    expect(groupTarget([flat, office, trip])).toBeNull();
  });

  test('the last group is one you are no longer in (a backup from another phone): the list', () => {
    expect(groupTarget([flat, trip], office.id)).toBeNull();
  });

  test('no groups: the list', () => {
    expect(groupTarget([], office.id)).toBeNull();
  });
});

describe('the settings survive a save', () => {
  const withSettings = (extra: Record<string, unknown>) => ({
    ...freshBook(),
    settings: { ...freshBook().settings, ...extra },
  });

  test('the last group and the list choice are kept', () => {
    const s = cleanBook(withSettings({ lastGroup: office.id, groupsList: true }))!.settings;
    expect(s.lastGroup).toBe(office.id);
    expect(s.groupsList).toBe(true);
  });

  test('a new book opens the last group, and junk values are dropped', () => {
    expect(cleanBook(freshBook())!.settings.groupsList).toBeUndefined();
    const s = cleanBook(withSettings({ lastGroup: 42, groupsList: 'yes' }))!.settings;
    expect(s.lastGroup).toBeUndefined();
    expect(s.groupsList).toBeUndefined();
  });
});
