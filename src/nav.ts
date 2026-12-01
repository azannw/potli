import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CatKind, Kind } from './book/model';

export type TabKey = 'activity' | 'stats' | 'accounts' | 'groups' | 'more';

export type Stack = {
  Main: { tab?: TabKey } | undefined;
  // New entry, or edit with id. `saved` fills it from a saved entry; `date` and `account` preset them.
  Add: { kind?: Kind; id?: string; date?: string; account?: string; saved?: string } | undefined;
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
  Settle: { gid: string };
  // from/to/amount come filled in from Settle up; empty for a payment typed by hand.
  Pay: { gid: string; from?: string; to?: string; amount?: number; id?: string };
};

export type Props<K extends keyof Stack> = NativeStackScreenProps<Stack, K>;
