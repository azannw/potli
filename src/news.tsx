// What's new: shown once on the first start after an update, and from More at any
// time. Each release that changes something people see gets a few lines here.
import React from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { C, F } from './theme';
import { Button, Icon, type IconName, Sheet, T } from './ui';

export interface News {
  icon: IconName;
  title: string;
  body: string;
}

/** Newest first. Only the version being run is shown after an update. */
export const NEWS: Array<{ version: string; items: News[] }> = [
  {
    version: '1.2.1',
    items: [
      { icon: 'pen', title: 'Type a sentence', body: 'Write "450 for biryani" and Potli fills in the entry.' },
      { icon: 'receipt', title: 'Scan a receipt', body: 'Potli reads the total, the date and the shop. The photo stays on your phone.' },
    ],
  },
  {
    version: '1.1.6',
    items: [
      { icon: 'keys', title: 'Bigger keys', body: '1 2 3 are now at the top, as on your phone. Hold ⌫ to remove all of the amount.' },
      { icon: 'calc', title: 'A calculator', body: 'Tap the calculator key to multiply, divide or find a percent. Example: 1,500 − 10% = 1,350.' },
      {
        icon: 'people',
        title: 'Paid back',
        body: 'A friend sends back their part of a split? Mark the income Paid back. Potli updates the group. Paid back is not income.',
      },
      { icon: 'note', title: 'Back saves your changes', body: 'Change an entry and tap Back: Potli saves it. A payment in To check keeps the note that you typed.' },
      { icon: 'book', title: 'How to use', body: 'More has a guide to all parts of Potli, with pictures.' },
    ],
  },
];

export const newsFor = (version?: string) => NEWS.find((n) => n.version === version)?.items;

export function WhatsNew({ open, version, onClose }: { open: boolean; version: string; onClose: () => void }) {
  const items = newsFor(version) ?? [];
  // Room for every item on a big text size; past that the list scrolls.
  const { height } = useWindowDimensions();
  return (
    <Sheet open={open} onClose={onClose}>
      <View style={n.head}>
        <T v="label" style={n.kicker}>
          Potli {version}
        </T>
        <Text style={n.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
          What's new
        </Text>
      </View>
      <ScrollView style={{ maxHeight: Math.round(height * 0.6) }} contentContainerStyle={n.listIn}>
        {items.map((it) => (
          <View key={it.title} style={n.item}>
            <View style={n.icon}>
              <Icon name={it.icon} size={20} color={C.fg} />
            </View>
            <View style={n.text}>
              <T style={n.itemTitle}>{it.title}</T>
              <T v="sub" style={n.itemBody}>
                {it.body}
              </T>
            </View>
          </View>
        ))}
      </ScrollView>
      <Button label="Got it" onPress={onClose} style={n.button} />
    </Sheet>
  );
}

const n = StyleSheet.create({
  head: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 8, gap: 2 },
  kicker: { textTransform: 'uppercase', letterSpacing: 0.8 },
  title: { fontFamily: F.semibold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, color: C.fg },
  listIn: { paddingHorizontal: 20, paddingTop: 8, gap: 18 },
  item: { flexDirection: 'row', gap: 14 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 3, paddingTop: 1 },
  itemTitle: { fontFamily: F.semibold, fontSize: 15.5 },
  itemBody: { fontSize: 14, lineHeight: 19.5, color: C.fg2 },
  button: { marginHorizontal: 20, marginTop: 20 },
});
