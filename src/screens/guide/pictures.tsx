// Pictures of Potli for the walkthrough and How to use. Each one is the app's own
// parts (the real rows, day strips, figures, keys and buttons) drawn from a
// made-up book (./demo), so a picture looks exactly as the app does today and
// never shows anyone's real money.
import React, { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { C, F } from '../../theme';
import { Big, Box, Button, Choices, Donut, Fab, FabSide, Figures, Head, Icon, IconBtn, Item, Label, Nav, Row, SideBar, Switch, T, Tabs, s as ui } from '../../ui';
import { rsx } from '../../money';
import { DemoBook } from '../../book/store';
import { DateTimeRow, NoteRow, PeriodBar, PillButton, TxnRow } from '../../parts';
import { CalcKeys, CalcPad } from '../../calculator';
import { CheckRow, DayHead } from '../tabs/Activity';
import { Opt, Segments } from '../Add';
import { DEMO_BOOK, DEMO_CHECK, DEMO_STATS, DEMO_TXNS as D } from './demo';

const noop = () => {};

/**
 * A screenshot of the app, drawn live: the parts are laid out at the phone's own
 * width, as on the real screen, then shrunk to fit the space (and `maxHeight`).
 * Looks, but does not take taps.
 */
export function Card({ children, maxHeight }: { children: React.ReactNode; maxHeight?: number }) {
  const { width: phone } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const [tall, setTall] = useState(0);
  const scale = room && tall ? Math.min((room - 2) / phone, maxHeight ? (maxHeight - 2) / tall : 1) : 0;
  return (
    <DemoBook.Provider value={DEMO_BOOK}>
      <View
        style={p.slot}
        onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        {/* Until both sizes are known the picture draws at full size in the frame (its
            right edge cut), so it is never missing; then it shrinks to fit whole. */}
        <View
          style={[p.card, scale ? { width: phone * scale + 2, height: tall * scale + 2 } : p.cardFull]}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants">
          {/* Laid out at the phone's width always, so the measure is the full-size one. */}
          <View style={[p.screen, { width: phone }, scale ? { transform: [{ scale }] } : null]}>
            <View onLayout={(e) => setTall(e.nativeEvent.layout.height)}>{children}</View>
          </View>
        </View>
      </View>
    </DemoBook.Provider>
  );
}

/** Activity: the month, its figures, and the days with their entries. */
export function ActivityPic({ maxHeight }: { maxHeight?: number }) {
  return (
    <Card maxHeight={maxHeight}>
      <PeriodBar
        label="Dec 2026"
        unit="month"
        onPrev={noop}
        onNext={noop}
        onPick={noop}
        right={
          <>
            <IconBtn icon="search" a11y="Search" color={C.fg2} onPress={noop} />
            <PillButton label="Daily" a11y="Daily" onPress={noop} />
          </>
        }
      />
      <Figures
        items={[
          { label: 'Income', value: '20,000', color: C.income },
          { label: 'Expenses', value: '8,450', color: C.expense },
          { label: 'Total', value: '11,550' },
        ]}
        style={p.figsLine}
      />
      <DayHead date="2026-12-04" inn={0} out={179000} first onPress={noop} />
      <CheckRow s={DEMO_CHECK} onPress={noop} />
      <TxnRow t={D.foodpanda} onPress={noop} />
      <TxnRow t={D.careem} onPress={noop} />
      <TxnRow t={D.chai} onPress={noop} last />
      <DayHead date="2026-12-03" inn={0} out={110000} first={false} onPress={noop} />
      <TxnRow t={D.netflix} onPress={noop} />
      <TxnRow t={D.load} onPress={noop} last />
      <FabSide icon="pen" onPress={noop} a11y="Write an entry" />
      <Fab onPress={noop} />
    </Card>
  );
}

/** The New entry screen: the kinds, the amount with its sum, the rows, and the keys. */
export function AddPic({ maxHeight }: { maxHeight?: number }) {
  return (
    <Card maxHeight={maxHeight}>
      <Nav left={{ icon: 'x', a11y: 'Close', onPress: noop }} title="New entry" right={[{ icon: 'star', a11y: 'Favourites', onPress: noop }]} />
      <Segments items={KINDS} value="expense" onChange={noop} />
      <View style={p.amount}>
        <View style={p.amountLine}>
          <Text style={p.rs}>Rs</Text>
          <Text style={p.sum}>
            850<Text style={p.sign}> + </Text>120
          </Text>
          <View style={p.flex} />
          <Text style={p.total}>= 970</Text>
        </View>
      </View>
      <Box>
        <DateTimeRow date="2026-12-04" ms={D.chai.created} onDate={noop} onTime={noop} />
        <Item label="Category" value="Food" chevron onPress={noop} />
        <Item label="Account" value="Easypaisa" chevron onPress={noop} />
        <NoteRow value="Lunch with Ali" onChange={noop} />
      </Box>
      <View style={p.desc}>
        <T style={p.descText}>Description</T>
        <Icon name="camera" size={22} color={C.fg2} />
      </View>
      <View style={p.opts}>
        <Opt fill name="Split" icon={(c) => <Icon name="split" size={19} color={c} />} a11y="Split" onPress={noop} />
        <Opt fill name="Repeat" icon={(c) => <Icon name="repeat" size={19} color={c} />} a11y="Repeat" onPress={noop} />
      </View>
      <CalcKeys onKey={noop} onDone={noop} onCalc={noop} doneLabel="Save" doneColor={C.expense} keyHeight={54} />
    </Card>
  );
}

const KINDS = [
  { key: 'income' as const, label: 'Income' },
  { key: 'expense' as const, label: 'Expense' },
  { key: 'transfer' as const, label: 'Transfer' },
];

/** The writing bar over a day's entries, with the words that it understood. */
export function SayPic() {
  const word = (t: string, lit?: 'word' | 'money') => (
    <View style={[p.word, lit && p.wordLit, lit === 'money' && p.moneyLit]}>
      <Text style={[p.wordText, lit && { color: lit === 'money' ? C.expense : C.fg }]}>{t}</Text>
    </View>
  );
  return (
    <Card>
      <View style={p.behind}>
        <DayHead date="2026-12-04" inn={0} out={179000} first onPress={noop} />
        <TxnRow t={D.foodpanda} onPress={noop} />
        <TxnRow t={D.careem} onPress={noop} />
      </View>
      <View style={p.write}>
        {word('450', 'money')}
        {word('for')}
        {word('biryani', 'word')}
        {word('from')}
        {word('cash', 'word')}
        <View style={p.flex} />
        <View style={p.writeTick}>
          <Icon name="ok" size={19} color={C.on} stroke={2.2} />
        </View>
      </View>
    </Card>
  );
}

/** The rows under the amount: date and time, category, account, note, description, Split and Repeat. */
export function FormPic() {
  return (
    <Card>
      <View style={p.formTop}>
        <Box>
          <DateTimeRow date="2026-12-04" ms={D.chai.created} onDate={noop} onTime={noop} />
          <Item label="Category" value="Food" chevron onPress={noop} />
          <Item label="Account" value="Easypaisa" chevron onPress={noop} />
          <NoteRow value="Lunch with Ali" onChange={noop} />
        </Box>
        <View style={p.desc}>
          <T style={p.descText}>Description</T>
          <Icon name="camera" size={22} color={C.fg2} />
        </View>
        <View style={p.opts}>
          <Opt fill name="Split" icon={(c) => <Icon name="split" size={19} color={c} />} a11y="Split" onPress={noop} />
          <Opt fill name="Repeat" icon={(c) => <Icon name="repeat" size={19} color={c} />} label="Monthly" on a11y="Repeat" onPress={noop} />
        </View>
      </View>
    </Card>
  );
}

/** The Accounts tab: what you have, by kind of account. */
export function AccountsPic() {
  const r = (v: number) => rsx(v);
  return (
    <Card>
      <Nav root title="Accounts" right={[{ icon: 'plus', a11y: 'New account', onPress: noop }]} />
      <Figures
        items={[
          { label: 'Assets', value: '15,550', color: C.income },
          { label: 'Liabilities', value: '0', color: C.expense },
          { label: 'Total', value: '15,550' },
        ]}
        style={[p.figsLine, p.gap6]}
      />
      <Head left="Cash and wallets" right={r(755000)} />
      <Row title="Cash" value={r(120000)} onPress={noop} />
      <Row title="Easypaisa" value={r(345000)} onPress={noop} />
      <Row title="NayaPay" value={r(290000)} onPress={noop} last />
      <Head left="Bank" />
      <Row title="Meezan" value={r(800000)} onPress={noop} last />
    </Card>
  );
}

/** Only the keys, under the amount: for the parts of the guide about typing it. */
export function KeysPic() {
  return (
    <Card>
      <View style={p.amount}>
        <View style={p.amountLine}>
          <Text style={p.rs}>Rs</Text>
          <Text style={p.sum}>
            850<Text style={p.sign}> + </Text>120
          </Text>
          <View style={p.flex} />
          <Text style={p.total}>= 970</Text>
        </View>
      </View>
      <CalcKeys onKey={noop} onDone={noop} onCalc={noop} doneLabel="Save" doneColor={C.expense} keyHeight={56} />
    </Card>
  );
}

/** The calculator, part way through a sum with a percent. */
export function CalcPic() {
  return (
    <Card>
      <Nav left={{ icon: 'x', a11y: 'Close', onPress: noop }} title="Calculator" />
      <View style={p.calcTop}>
        <CalcPad expr="1500-10%" setExpr={noop} color={C.expense} onDone={noop} keysHeight={340} />
      </View>
    </Card>
  );
}

/** A bank alert, and what Potli makes of it: an entry with a dot, or one To check. */
export function AlertPic({ maxHeight }: { maxHeight?: number }) {
  return (
    <Card maxHeight={maxHeight}>
      <View style={p.shade}>
        <View style={p.notice}>
          <View style={p.noticeIcon}>
            <Icon name="wallet" size={15} color={C.on} />
          </View>
          <View style={p.flex}>
            <T style={p.noticeTitle}>Easypaisa · now</T>
            <T v="sub" lines={2} style={p.noticeBody}>
              Rs. 1,280.00 paid to FOODPANDA from your Easypaisa account.
            </T>
          </View>
        </View>
        <View style={p.arrow}>
          <Icon name="arrowDown" size={18} color={C.fg3} />
        </View>
      </View>
      <DayHead date="2026-12-04" inn={0} out={128000} first onPress={noop} />
      <TxnRow t={D.foodpanda} onPress={noop} />
      <CheckRow s={DEMO_CHECK} onPress={noop} />
    </Card>
  );
}

/** Money between your own accounts: a transfer, not spending. */
export function TransferPic() {
  return (
    <Card>
      <DayHead date="2026-12-03" inn={0} out={0} first onPress={noop} />
      <TxnRow t={D.load} onPress={noop} />
      <TxnRow t={D.atm} onPress={noop} last />
    </Card>
  );
}

/** A group's Balances: what you get back, and everyone's balance. */
export function GroupPic({ maxHeight }: { maxHeight?: number }) {
  const people: Array<[string, number]> = [
    ['You', 145000],
    ['Ali', -100000],
    ['Omar', -45000],
    ['Bilal', 0],
  ];
  return (
    <Card maxHeight={maxHeight}>
      <Nav back={noop} title="Flat Roommates" right={[{ icon: 'uplus', a11y: 'Invite', onPress: noop }]} />
      <Tabs
        tabs={[
          { key: 'balances', label: 'Balances' },
          { key: 'expenses', label: 'Payments' },
        ]}
        value="balances"
        onChange={noop}
      />
      <View style={p.groupTop}>
        <T v="label">You get back</T>
        <Big value="1,450" style={{ color: C.income }} />
      </View>
      <Label>Everyone</Label>
      {people.map(([name, v], i) => (
        <View key={name} style={[p.member, i === people.length - 1 && p.noLine]}>
          <View style={p.memberLine}>
            <T lines={1} style={p.flex}>
              {name}
            </T>
            <T style={{ color: v === 0 ? C.fg3 : v > 0 ? C.income : C.expense }}>{rsx(Math.abs(v))}</T>
          </View>
          <SideBar value={v} max={145000} />
        </View>
      ))}
      <View style={p.settle}>
        <Button label="Settle up" icon="xfer" onPress={noop} />
      </View>
    </Card>
  );
}

/** A split bill in your list (your part, the whole bill under it), and the money paid back. */
export function SplitPic() {
  return (
    <Card>
      <DayHead date="2026-12-03" inn={0} out={0} first onPress={noop} />
      <TxnRow t={D.paidBack} onPress={noop} last />
      <DayHead date="2026-12-02" inn={0} out={100000} first={false} onPress={noop} />
      <TxnRow t={D.dinner} onPress={noop} last />
    </Card>
  );
}

/** The Paid back list, as it opens over an income entry. */
export function PaidBackPic() {
  return (
    <Card>
      <View style={p.sheetBack}>
      <View style={[ui.sheet, p.sheetStatic]}>
        <View style={ui.grab} />
        <View style={ui.sheetHead}>
          <T v="nav" style={p.sheetTitle}>
            Paid back by
          </T>
        </View>
        <Item label="Group" value="Flat Roommates" chevron onPress={noop} />
        <Choices
          items={[
            { key: 'ali', label: 'Ali', sub: 'Owes you Rs 1,000' },
            { key: 'omar', label: 'Omar', sub: 'Owes you Rs 450' },
            { key: 'bilal', label: 'Bilal', sub: 'Owes you nothing' },
          ]}
          value="ali"
          onPick={noop}
        />
      </View>
      </View>
    </Card>
  );
}

const PALETTE = ['#f87171', '#fb923c', '#fbbf24', '#a3e635', '#34d399', '#22d3ee'];

/** Stats: this month's spending by category, as the Stats tab shows it. */
export function StatsPic({ maxHeight }: { maxHeight?: number }) {
  const total = DEMO_STATS.reduce((a, r) => a + r.amount, 0);
  const name = (id: string) => DEMO_BOOK.cats.find((c) => c.id === id)?.name ?? '';
  return (
    <Card maxHeight={maxHeight}>
      <PeriodBar label="Dec 2026" unit="month" onPrev={noop} onNext={noop} onPick={noop} right={<PillButton label="Monthly" a11y="Monthly" onPress={noop} />} />
      <Tabs
        tabs={[
          { key: 'income', label: 'Income  20,000' },
          { key: 'expense', label: 'Expenses  8,450' },
        ]}
        value="expense"
        onChange={noop}
        tint={C.expense}
      />
      <View style={p.donut}>
        <Donut values={DEMO_STATS.map((r) => r.amount)} colors={PALETTE} size={170} width={22} />
        <View style={p.donutMid}>
          <T v="label">Spent</T>
          <T v="fig" style={p.donutFig}>
            8,450
          </T>
        </View>
      </View>
      <View style={p.statRows}>
        {DEMO_STATS.map((r, i) => (
          <Row
            key={r.cat}
            left={
              <View style={[p.pct, { backgroundColor: PALETTE[i] }]}>
                <Text style={p.pctText}>{Math.round((r.amount / total) * 100)}%</Text>
              </View>
            }
            title={name(r.cat)}
            value={rsx(r.amount)}
            style={p.statRow}
            last={i === DEMO_STATS.length - 1}
          />
        ))}
      </View>
    </Card>
  );
}

/** Search: one box that reads notes, amounts, dates, days and times. */
export function SearchPic() {
  return (
    <Card>
      <Nav back={noop} title="Search" />
      <View style={p.searchWrap}>
        <View style={[ui.input, p.searchField]}>
          <Icon name="search" size={19} color={C.fg3} />
          <T>chai 5pm</T>
        </View>
      </View>
      <Tabs
        tabs={[
          { key: 'all', label: 'All' },
          { key: 'expense', label: 'Expenses' },
          { key: 'income', label: 'Income' },
          { key: 'transfer', label: 'Transfers' },
        ]}
        value="all"
        onChange={noop}
      />
      <View style={p.found}>
        <T v="label">1 entry</T>
        <T v="label">Expenses 60</T>
      </View>
      <TxnRow t={D.chai} date onPress={noop} last />
    </Card>
  );
}

/** A screen of More, for the parts of the guide that live there. */
export function MorePic({ rows }: { rows: Array<{ label: string; sub?: string; value?: string; on?: boolean; strong?: boolean }> }) {
  return (
    <Card>
      <Box style={p.moreBox}>
        {rows.map((r) => (
          <Item
            key={r.label}
            label={r.label}
            sub={r.sub}
            value={r.value}
            strong={r.strong}
            chevron={r.on === undefined && !r.strong}
            onPress={noop}
            right={r.on === undefined ? undefined : <Switch on={r.on} onChange={noop} />}
          />
        ))}
      </Box>
    </Card>
  );
}

const p = StyleSheet.create({
  slot: { alignSelf: 'stretch', alignItems: 'center' },
  cardFull: { alignSelf: 'stretch' },
  card: { borderRadius: 18, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg, overflow: 'hidden' },
  // Shrunk from its top left corner, so it stays inside the frame.
  screen: { transformOrigin: 'top left', backgroundColor: C.bg },
  flex: { flex: 1, minWidth: 0 },
  figsLine: { borderBottomWidth: 1, borderBottomColor: C.line3 },
  // The amount under the kinds, as on the New entry screen.
  amount: { marginHorizontal: 16, marginBottom: 12, paddingTop: 6, paddingBottom: 8, minHeight: 50, justifyContent: 'flex-end', borderBottomWidth: 1.5, borderBottomColor: C.expense },
  amountLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  rs: { fontFamily: F.medium, fontSize: 15, color: C.fg3 },
  sum: { fontFamily: F.regular, fontSize: 28, lineHeight: 34, letterSpacing: -0.2, color: C.fg, fontVariant: ['tabular-nums'] },
  sign: { color: C.fg3 },
  total: { fontFamily: F.medium, fontSize: 15, color: C.expense, fontVariant: ['tabular-nums'] },
  desc: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginTop: 6, paddingTop: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.line2 },
  descText: { flex: 1, color: C.fg3 },
  opts: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 14 },
  calcTop: { height: 520 },
  formTop: { paddingTop: 12 },
  behind: { opacity: 0.4 },
  write: { height: 50, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 11, backgroundColor: C.s1, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line2 },
  word: { height: 24, justifyContent: 'center', paddingHorizontal: 4, borderRadius: 6.5 },
  wordLit: { backgroundColor: 'rgba(236,236,238,0.115)' },
  moneyLit: { backgroundColor: 'rgba(248,113,113,0.17)' },
  wordText: { fontFamily: F.regular, fontSize: 17.5, color: C.fg2, includeFontPadding: false },
  writeTick: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: C.fg },
  gap6: { marginBottom: 6 },
  shade: { paddingHorizontal: 12, paddingTop: 12 },
  notice: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 18, backgroundColor: C.s2 },
  noticeIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.fg, alignItems: 'center', justifyContent: 'center' },
  noticeTitle: { fontFamily: F.medium, fontSize: 13.5 },
  noticeBody: { color: C.fg2, marginTop: 2 },
  arrow: { alignItems: 'center', paddingVertical: 8 },
  groupTop: { paddingHorizontal: 16, paddingTop: 22, paddingBottom: 10, alignItems: 'center' },
  member: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: C.line },
  noLine: { borderBottomWidth: 0 },
  memberLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  settle: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 18 },
  sheetBack: { backgroundColor: C.scrim, paddingTop: 40 },
  // The real sheet caps its height at a share of the screen; here it sits in a picture, so no cap.
  sheetStatic: { position: 'relative', paddingBottom: 12, maxHeight: 2000 },
  sheetTitle: { fontSize: 16 },
  donut: { alignItems: 'center', justifyContent: 'center', paddingTop: 18, paddingBottom: 12 },
  donutMid: { position: 'absolute', alignItems: 'center' },
  donutFig: { fontSize: 20, lineHeight: 26, letterSpacing: -0.6, color: C.expense },
  statRows: { borderTopWidth: 0.5, borderTopColor: C.line },
  statRow: { minHeight: 50 },
  pct: { minWidth: 50, height: 26, paddingHorizontal: 6, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  pctText: { fontFamily: F.semibold, fontSize: 12.5, color: C.on, fontVariant: ['tabular-nums'] },
  searchWrap: { paddingHorizontal: 12, paddingBottom: 6 },
  searchField: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12 },
  found: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 },
  moreBox: { marginVertical: 12 },
});
