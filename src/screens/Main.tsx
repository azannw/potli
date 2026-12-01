import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { Icon, IconName, Tap } from '../ui';
import type { Props, TabKey } from '../nav';
import ActivityTab from './tabs/Activity';
import StatsTab from './tabs/Stats';
import AccountsTab from './tabs/Accounts';
import GroupsTab from './tabs/Groups';
import MoreTab from './tabs/More';

// A tab tap re-renders only the tab bar: the tabs themselves keep their last render.
const Activity = memo(ActivityTab);
const Stats = memo(StatsTab);
const Accounts = memo(AccountsTab);
const Groups = memo(GroupsTab);
const More = memo(MoreTab);

const TABS: Array<{ key: TabKey; label: string; icon: IconName }> = [
  { key: 'activity', label: 'Activity', icon: 'list' },
  { key: 'stats', label: 'Stats', icon: 'pie' },
  { key: 'accounts', label: 'Accounts', icon: 'wallet' },
  { key: 'groups', label: 'Groups', icon: 'people' },
  { key: 'more', label: 'More', icon: 'more' },
];

export default function Main({ navigation, route }: Props<'Main'>) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>(route.params?.tab ?? 'activity');
  // Tabs mount on first visit and then stay, so switching back is instant and keeps scroll.
  const [seen, setSeen] = useState<TabKey[]>([tab]);

  const go = useCallback((k: TabKey) => {
    setTab(k);
    setSeen((s) => (s.includes(k) ? s : [...s, k]));
  }, []);

  // Every navigate('Main', { tab }) brings a new params object, so the same tab twice still switches.
  useEffect(() => {
    if (route.params?.tab) go(route.params.tab);
  }, [route.params]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back on another tab goes to Activity first, then leaves the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused() || tab === 'activity') return false;
      go('activity');
      return true;
    });
    return () => sub.remove();
  }, [tab, navigation]); // eslint-disable-line react-hooks/exhaustive-deps

  const render = (k: TabKey) => {
    switch (k) {
      case 'activity':
        return <Activity navigation={navigation} goTab={go} />;
      case 'stats':
        return <Stats navigation={navigation} />;
      case 'accounts':
        return <Accounts navigation={navigation} />;
      case 'groups':
        return <Groups navigation={navigation} />;
      case 'more':
        return <More navigation={navigation} />;
    }
  };

  // The open tab sits on a soft pill that slides to the tab you tap.
  const at = TABS.findIndex((t) => t.key === tab);
  const [barW, setBarW] = useState(0);
  const slide = useRef(new Animated.Value(at)).current;
  useEffect(() => {
    Animated.spring(slide, { toValue: at, speed: 16, bounciness: 5, useNativeDriver: true }).start();
  }, [at, slide]);
  const cell = barW / TABS.length;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1 }}>
        {TABS.map((t) =>
          seen.includes(t.key) ? (
            <View key={t.key} style={[StyleSheet.absoluteFill, { display: tab === t.key ? 'flex' : 'none' }]}>
              {render(t.key)}
            </View>
          ) : null,
        )}
      </View>
      {/* Icons only, like the phone's own dock; each still says its name to TalkBack. */}
      <View
        style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}
        accessibilityRole="tablist"
        onLayout={(e) => setBarW(e.nativeEvent.layout.width)}>
        {barW > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.pill, { left: (cell - PILL_W) / 2, transform: [{ translateX: Animated.multiply(slide, cell) }] }]}
          />
        ) : null}
        {TABS.map((t) => {
          const on = t.key === tab;
          return (
            <Tap key={t.key} onPress={() => go(t.key)} role="tab" selected={on} a11y={t.label} scale={0.86} style={styles.item}>
              <Icon name={t.icon} size={23} color={on ? C.fg : C.fg3} stroke={on ? 1.9 : 1.7} />
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

const PILL_W = 60;
const BAR_TOP = 9;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.line,
    backgroundColor: C.bg,
    paddingTop: BAR_TOP,
  },
  item: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', top: BAR_TOP, width: PILL_W, height: 36, borderRadius: 18, backgroundColor: C.s2 },
});
