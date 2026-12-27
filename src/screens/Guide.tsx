// How to use: every part of Potli, one at a time. Each part has a picture made
// from the app's own parts with made-up entries (./guide/pictures), what the part
// is for, the steps, and notes. The words follow ASD-STE100: short sentences, one
// action in each step, a step starts with its verb, one word for one thing.
import React, { useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, F } from '../theme';
import { Box, Button, Icon, type IconName, Item, Nav, Screen, T } from '../ui';
import type { Props } from '../nav';
import {
  AccountsPic,
  ActivityPic,
  AddPic,
  AlertPic,
  CalcPic,
  FormPic,
  GroupPic,
  MorePic,
  PaidBackPic,
  SayPic,
  SearchPic,
  SplitPic,
  StatsPic,
  TransferPic,
} from './guide/pictures';

interface Part {
  key: string;
  icon: IconName;
  title: string;
  /** What this part of the app is, in one or two sentences. */
  about: string;
  pics: React.ReactNode[];
  steps?: string[];
  notes?: string[];
}

const PARTS: Part[] = [
  {
    key: 'activity',
    icon: 'list',
    title: 'Your month',
    about: 'Activity shows each day of the month, with the totals at the top.',
    pics: [<ActivityPic key="a" />],
    steps: ['Tap < or > to change the month.', 'Tap Daily to see a calendar or the whole year.'],
    notes: ['Blue is money in. Red is money out.'],
  },
  {
    key: 'add',
    icon: 'plus',
    title: 'Add an entry',
    about: 'One payment that goes out or comes in.',
    pics: [<AddPic key="a" />],
    steps: ['Tap +.', 'Type the amount.', 'Select a category and an account.', 'Tap Save.'],
    notes: ['Hold Save to save and add one more.'],
  },
  {
    key: 'say',
    icon: 'receipt',
    title: 'Write it or scan it',
    about: 'Write an entry as one sentence, or take a photo of the receipt.',
    pics: [<SayPic key="a" />],
    steps: ['On Activity, tap the pencil.', 'Write a sentence, for example "450 for biryani from cash".', 'Tap the tick to save.'],
    notes: [
      'The words that Potli understands light up.',
      'To scan a receipt, tap the receipt next to the empty line. Potli finds the total, the date and the shop. The photo is read on your phone.',
    ],
  },
  {
    key: 'calc',
    icon: 'calc',
    title: 'Sums and the calculator',
    about: 'Add, subtract, multiply or find a percent while you type.',
    pics: [<CalcPic key="a" />],
    steps: ['Tap + or − on the keys to add or subtract.', 'For ×, ÷, % or brackets, tap the calculator key.', 'Tap Done to use the answer.'],
    notes: ['Hold ⌫ to clear the amount.'],
  },
  {
    key: 'more',
    icon: 'pen',
    title: 'More on an entry',
    about: 'A date and time, a photo, and a repeat.',
    pics: [<FormPic key="a" />],
    steps: [
      'Tap the date or the time to change it.',
      'Tap the camera to add a photo of a receipt.',
      'Tap Repeat for rent or a bill each month.',
      'Tap the star to keep an entry that you add often.',
    ],
    notes: ['To change an entry, open it, change it and go back. Potli saves it.'],
  },
  {
    key: 'transfer',
    icon: 'xfer',
    title: 'Move money between accounts',
    about: 'A transfer is not an expense and not income.',
    pics: [<TransferPic key="a" />],
    steps: ['Tap +, then Transfer.', 'Select From and To.', 'Tap Save.'],
    notes: ['Cash from an ATM is a transfer from the bank to Cash.'],
  },
  {
    key: 'accounts',
    icon: 'wallet',
    title: 'Accounts',
    about: 'Cash, your bank and your wallets, each with its balance.',
    pics: [<AccountsPic key="a" />],
    steps: ['Tap Accounts, then + to add one.', 'Tap an account to see its entries.', 'Tap Adjust to correct a balance.'],
  },
  {
    key: 'alerts',
    icon: 'bell',
    title: 'Bank alerts',
    about: 'Potli adds the payments from your bank and wallet alerts.',
    pics: [<AlertPic key="a" />],
    steps: ['In More, turn on Record from notifications.', 'Allow access, and allow SMS.', 'Open each payment marked To check.'],
    notes: ['Potli remembers the account and the category that you select for each bank and shop.'],
  },
  {
    key: 'groups',
    icon: 'people',
    title: 'Split with friends',
    about: 'A group shares costs, for example with flatmates or on a trip.',
    pics: [<GroupPic key="a" />],
    steps: ['Tap Groups, then Start a group.', 'Send the code to your friends.', 'On an expense, tap Split and select the group.'],
    notes: ['Only your part counts as your expense.'],
  },
  {
    key: 'paidback',
    icon: 'carry',
    title: 'A friend pays you back',
    about: 'Their part of a split comes back to you.',
    pics: [<PaidBackPic key="a" />, <SplitPic key="b" />],
    steps: ['Open the income.', 'Tap Paid back and select the person.', 'Tap Save.'],
    notes: ['It is not income, and the group shows that they paid.'],
  },
  {
    key: 'stats',
    icon: 'pie',
    title: 'Stats and budget',
    about: 'Where your money goes, by category.',
    pics: [<StatsPic key="a" />],
    steps: ['Tap Stats.', 'Tap a category to see its entries.', 'In More, tap Budget to set a limit.'],
  },
  {
    key: 'search',
    icon: 'search',
    title: 'Search',
    about: 'Find any entry from a note, an amount, a date or a time.',
    pics: [<SearchPic key="a" />],
    steps: ['On Activity, tap the search icon.', 'Type what you want to find.'],
    notes: ['36 finds 36, 360 and 3,600. Try: chai 5pm, 3 dec, friday.'],
  },
  {
    key: 'backup',
    icon: 'copy',
    title: 'Back up',
    about: 'Your entries are only on this phone.',
    pics: [
      <MorePic
        key="a"
        rows={[
          { label: 'Back up', strong: true },
          { label: 'Export to Excel', strong: true },
          { label: 'Restore from a backup', strong: true },
        ]}
      />,
    ],
    steps: ['In More, tap Back up.', 'Save the file to Google Drive.', 'On a new phone, tap Restore from a backup.'],
    notes: ['Restore replaces the entries on that phone.'],
  },
  {
    key: 'settings',
    icon: 'more',
    title: 'Useful settings',
    about: 'In More.',
    pics: [
      <MorePic
        key="a"
        rows={[
          { label: 'Quick add in notifications', on: true },
          { label: 'Daily reminder', value: '9:30 pm' },
          { label: 'App lock', on: true },
          { label: 'PC Manager', sub: 'Use Potli on a computer over Wi-Fi', value: 'Off' },
        ]}
      />,
    ],
    steps: [
      'Quick add puts Expense, Income and Transfer buttons in your notifications.',
      'Daily reminder reminds you on days with no entries.',
      'App lock asks for your fingerprint or PIN.',
      'PC Manager shows Potli on a computer on the same Wi-Fi.',
    ],
  },
];

export default function Guide({ navigation }: Props<'Guide'>) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const at = useRef<Record<string, number>>({});

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title="How to use" />
      <ScrollView ref={scroll} contentContainerStyle={g.page}>
        <View style={g.intro}>
          <Text style={g.h1} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
            How to use Potli
          </Text>
          <T style={g.lead}>Each part in a picture and a few steps.</T>
        </View>
        <Box>
          {PARTS.map((pt) => (
            <Item key={pt.key} label={pt.title} chevron onPress={() => scroll.current?.scrollTo({ y: (at.current[pt.key] ?? 0) - 8, animated: true })} />
          ))}
        </Box>
        {PARTS.map((pt) => (
          <View key={pt.key} style={g.part} onLayout={(e) => (at.current[pt.key] = e.nativeEvent.layout.y)}>
            <View style={g.head}>
              <View style={g.icon}>
                <Icon name={pt.icon} size={20} color={C.fg} />
              </View>
              <View style={g.flex}>
                <Text style={g.h2} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
                  {pt.title}
                </Text>
              </View>
            </View>
            <T style={g.about}>{pt.about}</T>
            {pt.pics.length ? <View style={g.pics}>{pt.pics}</View> : null}
            {pt.steps?.length ? (
              <View style={g.steps}>
                {pt.steps.map((st, n) => (
                  <View key={st} style={g.step}>
                    <View style={g.num}>
                      <Text style={g.numText} maxFontSizeMultiplier={1.2}>
                        {n + 1}
                      </Text>
                    </View>
                    <T style={g.stepText}>{st}</T>
                  </View>
                ))}
              </View>
            ) : null}
            {pt.notes?.length ? (
              <View style={g.tip}>
                <T v="label" style={g.noteHead}>
                  Tip
                </T>
                {pt.notes.map((nt) => (
                  <T key={nt} v="sub" style={g.tipText}>
                    {nt}
                  </T>
                ))}
              </View>
            ) : null}
          </View>
        ))}
        <View style={g.end}>
          <Button label="See the walkthrough again" kind="sec" onPress={() => navigation.navigate('Welcome', { again: true })} />
        </View>
      </ScrollView>
    </Screen>
  );
}

const g = StyleSheet.create({
  page: { paddingBottom: 40 },
  flex: { flex: 1, minWidth: 0 },
  intro: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 18, gap: 6 },
  h1: { fontFamily: F.semibold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, color: C.fg },
  lead: { color: C.fg2, lineHeight: 22 },
  part: { paddingHorizontal: 20, paddingTop: 36 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  count: { letterSpacing: 0.4 },
  h2: { fontFamily: F.semibold, fontSize: 20, lineHeight: 25, letterSpacing: -0.3, color: C.fg },
  about: { color: C.fg2, lineHeight: 22, marginBottom: 14 },
  pics: { gap: 12, marginBottom: 16 },
  steps: { gap: 12 },
  step: { flexDirection: 'row', gap: 12 },
  num: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: C.line3, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: F.medium, fontSize: 12, color: C.fg2 },
  stepText: { flex: 1, lineHeight: 22, color: C.fg },
  tip: { marginTop: 16, borderRadius: 12, backgroundColor: C.s1, paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  noteHead: { textTransform: 'uppercase', letterSpacing: 0.8 },
  tipText: { color: C.fg2, lineHeight: 19, fontSize: 13.5 },
  end: { paddingHorizontal: 20, paddingTop: 40 },
});
