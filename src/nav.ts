import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CatKind, Kind } from './book/model';

export type TabKey = 'activity' | 'stats' | 'accounts' | 'groups' | 'more';

export type Stack = {
  Main: { tab?: TabKey } | undefined;
  // New entry, or edit with id. `saved` fills it from a saved entry; `date` and `account` preset them.
  // `capture`: a notification from the check list, to add as an entry.
  // quick: opened from the notification, so it came in with no slide.
  // receipt: the photo of one, which is read and fills the form.
  Add: { kind?: Kind; id?: string; date?: string; account?: string; saved?: string; capture?: string; quick?: boolean; receipt?: string } | undefined;
  Check: undefined;
  Pc: undefined;
  About: undefined;
  Cat: { cat: string; kind: CatKind; start: string };
  Account: { id: string };
  AccountEdit: { id?: string } | undefined;
  Budget: undefined;
  Search: undefined;
  Categories: { kind?: CatKind } | undefined;
  Repeats: undefined;
  NewGroup: undefined;
  Invite: { gid: string; fresh?: boolean };
  Join: undefined;
  Who: { gid: string };
  // name, when known, draws the title before the group loads.
  Group: { gid: string; name?: string };
  Expense: { gid: string; id?: string };
  // One group expense or payment, with who owes whom for it.
  Entry: { gid: string; id: string };
  Settle: { gid: string };
  // from/to/amount come filled in from Settle up; empty for a payment typed by hand.
  Pay: { gid: string; from?: string; to?: string; amount?: number; id?: string };
  // The first-run walkthrough; `again` when How to use opens it (it then goes back).
  Welcome: { again?: boolean } | undefined;
  Guide: undefined;
};

export type Props<K extends keyof Stack> = NativeStackScreenProps<Stack, K>;

/**
 * Where the notification's Groups icon goes: your only group, else the group you
 * opened last while you are still in it, else null (the list of groups).
 */
export function groupTarget<G extends { id: string }>(groups: G[], last?: string): G | null {
  if (groups.length === 1) return groups[0];
  return groups.find((g) => g.id === last) ?? null;
}
