import React, { memo, useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from '../theme';
import { Icon, IconName } from '../ui';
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
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]} accessibilityRole="tablist">
        {TABS.map((t) => {
          const on = t.key === tab;
          return (
            <Pressable
              key={t.key}
              onPress={() => go(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.label}
              style={({ pressed }) => [styles.item, pressed && !on && { opacity: 0.6 }]}>
              <Icon name={t.icon} size={23} color={on ? C.fg : C.fg3} stroke={on ? 1.9 : 1.7} />
              <Text style={[styles.label, on && { color: C.fg }]} maxFontSizeMultiplier={1.1} numberOfLines={1}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.line,
    backgroundColor: C.bg,
    paddingTop: 7,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 2 },
  label: { fontFamily: F.medium, fontSize: 11, color: C.fg3 },
});
