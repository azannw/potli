// The walkthrough a new install opens on: five pages, swiped or stepped through
// with Next. Skip and Get started both go to the app. How to use can open it again.
import React, { useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { C, F } from '../theme';
import { Button, Logo, Screen, T } from '../ui';
import { setSettings } from '../book/store';
import type { Props } from '../nav';
import { ActivityPic, AddPic, AlertPic, GroupPic, StatsPic } from './guide/pictures';

const PAGES: Array<{ title: string; body: string; pic: React.ReactNode }> = [
  {
    title: 'Your money in one place',
    body: 'Write down the money that you spend and get. Potli works without the internet. Your accounts stay on this phone.',
    pic: <ActivityPic />,
  },
  {
    title: 'Add an entry in seconds',
    body: 'Type the amount, select a category, and tap Save. You can add and subtract while you type.',
    pic: <AddPic />,
  },
  {
    title: 'Potli reads your bank alerts',
    body: 'Turn on Record from notifications in More. Potli then adds the payments from your bank and wallet apps for you.',
    pic: <AlertPic />,
  },
  {
    title: 'Split bills with friends',
    body: 'Make a group and send its code to your friends. Split a bill and see who owes how much.',
    pic: <GroupPic />,
  },
  {
    title: 'See where your money goes',
    body: 'Stats shows your money by category. You can also set a budget, search all entries, and back up.',
    pic: <StatsPic />,
  },
];

export default function Welcome({ navigation, route }: Props<'Welcome'>) {
  const again = !!route.params?.again;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const last = page === PAGES.length - 1;
  // The picture takes what the words and buttons leave; it is cut at its foot, where it fades out.
  const picH = Math.max(260, Math.min(470, height - insets.top - insets.bottom - 330));

  const finish = () => {
    setSettings({ guided: true });
    if (again) navigation.goBack();
    else navigation.replace('Main');
  };
  const go = (i: number) => {
    pager.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== page) setPage(i);
  };

  return (
    <Screen>
      <View style={w.top}>
        <View style={w.brand}>
          <Logo size={22} />
          <Text style={w.brandText}>Potli</Text>
        </View>
        {last ? null : (
          <Pressable onPress={finish} hitSlop={12} accessibilityRole="button" accessibilityLabel="Skip the walkthrough" style={({ pressed }) => [w.skip, pressed && w.pressed]}>
            <T style={w.skipText}>{again ? 'Close' : 'Skip'}</T>
          </Pressable>
        )}
      </View>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        style={w.flex}>
        {PAGES.map((pg, i) => (
          <View
            key={pg.title}
            style={[w.page, { width }]}
            accessibilityElementsHidden={i !== page}
            importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'}>
            <View style={[w.pic, { height: picH }]}>
              {pg.pic}
              {/* The picture fades into the page at its foot, so it never ends in a hard cut. */}
              <Svg style={w.fade} width="100%" height="100%" pointerEvents="none">
                <Defs>
                  <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={C.bg} stopOpacity="0" />
                    <Stop offset="0.55" stopColor={C.bg} stopOpacity="0.75" />
                    <Stop offset="1" stopColor={C.bg} stopOpacity="1" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill="url(#fade)" />
              </Svg>
            </View>
            <Text style={w.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
              {pg.title}
            </Text>
            <Text style={w.body} maxFontSizeMultiplier={1.3}>
              {pg.body}
            </Text>
          </View>
        ))}
      </ScrollView>
      <View style={[w.foot, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={w.dots} accessibilityLabel={`Page ${page + 1} of ${PAGES.length}`}>
          {PAGES.map((pg, i) => (
            <Pressable key={pg.title} onPress={() => go(i)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Page ${i + 1}`}>
              <View style={[w.dot, i === page && w.dotOn]} />
            </Pressable>
          ))}
        </View>
        <Button label={last ? 'Get started' : 'Next'} onPress={() => (last ? finish() : go(page + 1))} style={w.next} />
      </View>
    </Screen>
  );
}

const w = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  top: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandText: { fontFamily: F.semibold, fontSize: 17, color: C.fg },
  skip: { paddingVertical: 6, paddingHorizontal: 4 },
  skipText: { color: C.fg2, fontFamily: F.medium },
  page: { paddingHorizontal: 24, paddingTop: 8 },
  pic: { overflow: 'hidden', borderRadius: 20 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  title: { fontFamily: F.semibold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, color: C.fg, marginTop: 18 },
  body: { fontFamily: F.regular, fontSize: 16, lineHeight: 23, color: C.fg2, marginTop: 10 },
  foot: { paddingHorizontal: 24, paddingTop: 10, gap: 18 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.line2 },
  dotOn: { width: 22, backgroundColor: C.fg },
  next: { alignSelf: 'stretch' },
});
