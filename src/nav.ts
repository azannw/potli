import type { NativeStackScreenProps } from '@react-navigation/native-stack';

export type Stack = {
  Home: undefined;
  NewGroup: undefined;
  Invite: { gid: string; fresh?: boolean };
  Join: undefined;
  Who: { gid: string };
  Group: { gid: string };
  Expense: { gid: string; id?: string };
  Settle: { gid: string };
  // from/to/amount come filled in from Settle up; empty for a payment typed by hand.
  Pay: { gid: string; from?: string; to?: string; amount?: number; id?: string };
};

export type Props<K extends keyof Stack> = NativeStackScreenProps<Stack, K>;
