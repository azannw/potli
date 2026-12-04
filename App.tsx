import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, BackHandler, DeviceEventEmitter, Easing, Linking, Modal, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { createNavigationContainerRef, DarkTheme, NavigationContainer, StackActions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getInitialNotification, getMessaging, onMessage, onNotificationOpenedApp } from '@react-native-firebase/messaging';
import { C, F } from './src/theme';
import { listenForUpdates, myGroups, useUid } from './src/data';
import { UidContext } from './src/uid';
import { Button, Logo, T, toast, ToastHost } from './src/ui';
import {
  askForQuickAddOnce,
  catchUp,
  getBook,
  ingestCaptures,
  loadBook,
  Native,
  setSettings,
  syncNotifications,
  useReady,
} from './src/book/store';
import { groupTarget, type Stack } from './src/nav';
import Main from './src/screens/Main';
import Add from './src/screens/Add';
import Cat from './src/screens/Cat';
import Account from './src/screens/Account';
import AccountEdit from './src/screens/AccountEdit';
import Budget from './src/screens/Budget';
import Search from './src/screens/Search';
import Categories from './src/screens/Categories';
import Repeats from './src/screens/Repeats';
import NewGroup from './src/screens/NewGroup';
import Invite from './src/screens/Invite';
import Join from './src/screens/Join';
import Who from './src/screens/Who';
import Group from './src/screens/Group';
import Expense from './src/screens/Expense';
import Settle from './src/screens/Settle';
import Pay from './src/screens/Pay';
import Entry from './src/screens/Entry';
import Check from './src/screens/Check';
import Pc from './src/screens/Pc';
import About from './src/screens/About';
import Welcome from './src/screens/Welcome';
import Guide from './src/screens/Guide';
import { newsFor, WhatsNew } from './src/news';
import { answerComputer } from './src/pc';

const Nav = createNativeStackNavigator<Stack>();
const nav = createNavigationContainerRef<Stack>();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, text: C.fg, border: C.line, primary: C.fg },
};

// Locks again after this long in the background.
const RELOCK_MS = 30_000;

/**
 * The quick-add notification's icons arrive as hisaab:// links: add/<kind>, activity,
 * search and groups. hisaab://home (the notification itself) just opens the app.
 */
function routeUrl(url: string | null) {
  if (!url || !nav.isReady()) return;
  const cur = nav.getCurrentRoute();
  const add = /^hisaab:\/\/add\/(expense|income|transfer)/.exec(url);
  if (add) {
    const kind = add[1] as 'expense' | 'income' | 'transfer';
    if (cur?.name === 'Add') nav.dispatch(StackActions.replace('Add', { kind }));
    else nav.navigate('Add', { kind });
    return;
  }
  if (url === 'hisaab://groups') {
    openGroupsLink();
    return;
  }
  if (url === 'hisaab://activity') {
    nav.navigate('Main', { tab: 'activity' });
    return;
  }
  if (url === 'hisaab://search' && cur?.name !== 'Search') nav.navigate('Search');
  // PC Manager's notification.
  if (url === 'hisaab://pc' && cur?.name !== 'Pc') nav.navigate('Pc');
}

function openGroup(gid?: string, name?: string) {
  if (!gid || !nav.isReady()) return;
  // Back to Main (the same one, so its tabs keep their place) on Groups, then the
  // group on top: Back from the group always lands on Groups and never on a copy.
  nav.dispatch(StackActions.popTo('Main', { tab: 'groups' }));
  nav.navigate('Group', name ? { gid, name } : { gid });
}

/**
 * The notification's Groups icon: straight into your only group, or the one you
 * opened last. More can send it to the list of groups instead.
 */
async function openGroupsLink() {
  const s = getBook().settings;
  // The group you opened last goes straight in, with no wait for sign-in or the
  // internet. Asking the server first found no groups at all on a cold start,
  // before sign-in had come back, and fell through to the list. A group you have
  // since left says so on its own page.
  const target = s.groupsList ? null : s.lastGroup ? { id: s.lastGroup, name: '' } : groupTarget(await myGroups());
  if (!nav.isReady()) return;
  const cur = nav.getCurrentRoute();
  if (!target) {
    nav.navigate('Main', { tab: 'groups' });
    return;
  }
  // Already looking at it: stay, rather than slide the same group in again.
  if (cur?.name === 'Group' && (cur.params as { gid?: string } | undefined)?.gid === target.id) return;
  openGroup(target.id, target.name || undefined);
}

/** Bank and wallet notifications the phone queued become entries; say so when the app is in front. */
function readCaptures() {
  ingestCaptures().then((n) => {
    if (n > 0 && AppState.currentState === 'active') toast(n === 1 ? 'Added 1 from a notification' : `Added ${n} from notifications`);
  });
}

// The opening screen stays this long, so the name is seen, then fades.
const SPLASH_MS = 1300;

/**
 * The opening screen: the potli where Android's launch screen drew it (the middle,
 * 96dp, res/drawable/splash_icon.xml), its name under it, and who made it at the
 * foot. The name and the foot rise in; the whole screen fades into the app.
 */
function Splash({ leaving, onGone, plain }: { leaving?: boolean; onGone?: () => void; plain?: boolean }) {
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(1)).current;
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!plain) Animated.timing(rise, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [rise, plain]);
  useEffect(() => {
    if (leaving) Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => onGone?.());
  }, [leaving, fade, onGone]);
  const up = { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] };
  // Not yet known to be opened from the icon: the dark window only, no logo to flash.
  if (plain) return <View style={[StyleSheet.absoluteFill, sp.page]} />;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, sp.page, { opacity: fade }]} pointerEvents={leaving ? 'none' : 'auto'}>
      <View style={sp.mid}>
        <Logo size={96} />
      </View>
      <Animated.View style={[sp.name, up]}>
        <Text style={sp.nameText} maxFontSizeMultiplier={1.2}>
          Potli
        </Text>
      </Animated.View>
      <Animated.View style={[sp.foot, { bottom: insets.bottom + 32 }, up]}>
        <Text style={sp.by} maxFontSizeMultiplier={1.2}>
          made by
        </Text>
        <Text style={sp.who} maxFontSizeMultiplier={1.2}>
          Azan Waseem
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const sp = StyleSheet.create({
  page: { backgroundColor: C.bg },
  wait: { flex: 1, backgroundColor: C.bg },
  mid: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  // Under the potli: half its 96 below the middle, then a gap.
  name: { position: 'absolute', top: '50%', left: 0, right: 0, alignItems: 'center', marginTop: 62 },
  nameText: { fontFamily: F.semibold, fontSize: 30, letterSpacing: -0.6, color: C.fg },
  foot: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 2 },
  by: { fontFamily: F.regular, fontSize: 12.5, color: C.fg3 },
  who: { fontFamily: F.medium, fontSize: 15, color: C.fg2 },
});

function Lock({ onUnlock }: { onUnlock: () => void }) {
  const insets = useSafeAreaInsets();
  const ask = useCallback(async () => {
    // The phone's own lock was removed: the app lock cannot work, so turn it off
    // instead of locking the person out.
    if (Native && !(await Native.canLock())) {
      setSettings({ lock: false });
      onUnlock();
      toast('App lock is off: this phone has no screen lock');
      return;
    }
    if (await Native?.unlock('Unlock Potli')) onUnlock();
  }, [onUnlock]);
  useEffect(() => {
    ask();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [ask]);
  // Its own window, so it also covers any open sheet (sheets are windows too).
  return (
    <Modal visible transparent={false} animationType="none" onRequestClose={() => {}} statusBarTranslucent navigationBarTranslucent>
      <View
        style={{
          flex: 1,
          backgroundColor: C.bg,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 18,
          paddingBottom: insets.bottom,
        }}>
        <Logo size={64} />
        <Button label="Unlock" icon="lock" kind="sec" onPress={ask} style={{ paddingHorizontal: 26, marginTop: 6 }} />
      </View>
    </Modal>
  );
}

type Note = { title: string; body: string; gid?: string };

/** A group reminder that arrives while the app is open: Android shows nothing then, so the app does. */
function Banner({ note, onPress }: { note: Note; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        opacity: pressed ? 0.85 : 1,
        position: 'absolute',
        top: insets.top + 8,
        left: 12,
        right: 12,
        backgroundColor: C.s2,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderWidth: 0.5,
        borderColor: C.line2,
      })}>
      <T v="medium" style={{ fontFamily: F.semibold }} lines={1}>
        {note.title}
      </T>
      {note.body ? (
        <T v="sub" lines={1}>
          {note.body}
        </T>
      ) : null}
    </Pressable>
  );
}

/** If a screen ever throws, show a way back instead of a blank app. */
class Guard extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
        <Logo size={56} />
        <T style={{ color: C.fg2, textAlign: 'center' }}>Something went wrong.</T>
        <Button label="Try again" kind="sec" onPress={() => this.setState({ failed: false })} style={{ paddingHorizontal: 26 }} />
      </View>
    );
  }
}

// PC Manager answers the computer from here on, whichever screen is open, or none.
answerComputer();

export default function App() {
  const ids = useUid();
  const ready = useReady();
  const [locked, setLocked] = useState(false);
  // Nothing is drawn until it is known whether the app starts locked.
  const [lockKnown, setLockKnown] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  // The opening screen, only when Potli is opened from its icon: held for SPLASH_MS,
  // then fading over the app. Opened from a notification (quick add, a reminder, an
  // update), the app comes up at once. Until that is known, the window stays plain.
  const [launch, setLaunch] = useState<'unknown' | 'icon' | 'link'>('unknown');
  const [held, setHeld] = useState(true);
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    let live = true;
    const url = Linking.getInitialURL().catch(() => null);
    const pushed = getInitialNotification(getMessaging()).catch(() => null);
    // Never wait long on either: a slow answer counts as opened from the icon.
    const late = new Promise<null>((ok) => setTimeout(() => ok(null), 400));
    Promise.race([Promise.all([url, pushed]), late.then(() => [null, null] as const)]).then(([u, m]) => {
      if (!live) return;
      if (u || m) {
        setLaunch('link');
        setSplash(false);
      } else setLaunch('icon');
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (launch !== 'icon') return;
    const t = setTimeout(() => setHeld(false), SPLASH_MS);
    return () => clearTimeout(t);
  }, [launch]);
  const splashGone = useCallback(() => setSplash(false), []);
  // What's new, once, on the first start after an update that has notes.
  const [news, setNews] = useState(false);
  const pendingUrl = useRef<string | null>(null);
  const awayAt = useRef<number | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    loadBook().then(() => {
      const st = getBook().settings;
      // Someone who already has entries knows the app: no walkthrough for them, ever.
      // Set before anything is drawn, so the first screen is Activity.
      if (!st.guided && getBook().txns.length) setSettings({ guided: true });
      setLocked(st.lock);
      setLockKnown(true);
      const v = Native?.version;
      if (Native?.updatedFrom && v && newsFor(v) && st.newsSeen !== v) setNews(true);
      askForQuickAddOnce();
      readCaptures();
    });
    // A notification read while the app is open comes in at once.
    const sub = DeviceEventEmitter.addListener('potliCapture', readCaptures);
    const offUpdates = listenForUpdates();
    return () => {
      sub.remove();
      offUpdates();
    };
  }, []);

  // Back in the app: catch up repeating entries, refresh the notification, lock again if away long.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') awayAt.current = Date.now();
      if (s === 'active') {
        catchUp();
        syncNotifications();
        readCaptures();
        if (getBook().settings.lock && awayAt.current && Date.now() - awayAt.current > RELOCK_MS) setLocked(true);
        awayAt.current = null;
      }
    });
    return () => sub.remove();
  }, []);

  // Quick-add buttons in the notification arrive as hisaab:// links.
  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (locked || !nav.isReady()) pendingUrl.current = url;
      else routeUrl(url);
    });
    return () => sub.remove();
  }, [locked]);

  useEffect(() => {
    if (!ids.uid) return;
    const m = getMessaging();
    const offMessage = onMessage(m, (msg) => {
      const n = msg.notification;
      if (!n?.title) return;
      setNote({ title: n.title, body: n.body ?? '', gid: msg.data?.gid as string | undefined });
      if (noteTimer.current) clearTimeout(noteTimer.current);
      noteTimer.current = setTimeout(() => setNote(null), 5000);
    });
    const offOpened = onNotificationOpenedApp(m, (msg) => openGroup(msg.data?.gid as string | undefined));
    return () => {
      offMessage();
      offOpened();
    };
  }, [ids.uid]);

  const onReady = () => {
    // A link that came in before navigation was ready.
    if (pendingUrl.current && !getBook().settings.lock) {
      routeUrl(pendingUrl.current);
      pendingUrl.current = null;
    }
    Linking.getInitialURL()
      .then((url) => {
        if (!url) return;
        if (getBook().settings.lock) pendingUrl.current = url;
        else routeUrl(url);
      })
      .catch(() => {});
    getInitialNotification(getMessaging())
      .then((msg) => openGroup(msg?.data?.gid as string | undefined))
      .catch(() => {});
  };

  const unlock = useCallback(() => {
    setLocked(false);
    const url = pendingUrl.current;
    pendingUrl.current = null;
    if (url) setTimeout(() => routeUrl(url), 50);
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <UidContext.Provider value={ids}>
        {!ready || !lockKnown ? (
          <View style={sp.wait} />
        ) : (
          <Guard>
            <NavigationContainer ref={nav} theme={theme} onReady={onReady}>
              <Nav.Navigator
                // A new install starts on the walkthrough.
                initialRouteName={getBook().settings.guided ? 'Main' : 'Welcome'}
                screenOptions={{
                  headerShown: false,
                  animation: 'slide_from_right',
                  contentStyle: { backgroundColor: C.bg },
                  // Screens under the top one stop re-rendering until they show again.
                  freezeOnBlur: true,
                }}>
                <Nav.Screen name="Main" component={Main} options={{ animation: 'fade' }} />
                <Nav.Screen name="Add" component={Add} options={{ animation: 'slide_from_bottom' }} />
                <Nav.Screen name="Cat" component={Cat} />
                <Nav.Screen name="Account" component={Account} />
                <Nav.Screen name="AccountEdit" component={AccountEdit} options={{ animation: 'slide_from_bottom' }} />
                <Nav.Screen name="Budget" component={Budget} />
                <Nav.Screen name="Search" component={Search} />
                <Nav.Screen name="Categories" component={Categories} />
                <Nav.Screen name="Repeats" component={Repeats} />
                <Nav.Screen name="NewGroup" component={NewGroup} options={{ animation: 'slide_from_bottom' }} />
                <Nav.Screen name="Invite" component={Invite} />
                <Nav.Screen name="Join" component={Join} />
                <Nav.Screen name="Who" component={Who} />
                <Nav.Screen name="Group" component={Group} />
                <Nav.Screen name="Expense" component={Expense} options={{ animation: 'slide_from_bottom' }} />
                <Nav.Screen name="Settle" component={Settle} />
                <Nav.Screen name="Pay" component={Pay} options={{ animation: 'slide_from_bottom' }} />
                <Nav.Screen name="Entry" component={Entry} />
                <Nav.Screen name="Check" component={Check} />
                <Nav.Screen name="Pc" component={Pc} />
                <Nav.Screen name="About" component={About} />
                <Nav.Screen name="Welcome" component={Welcome} options={{ animation: 'fade' }} />
                <Nav.Screen name="Guide" component={Guide} />
              </Nav.Navigator>
            </NavigationContainer>
            <ToastHost />
            {note && !locked ? (
              <Banner
                note={note}
                onPress={() => {
                  setNote(null);
                  openGroup(note.gid);
                }}
              />
            ) : null}
            {Native?.version ? (
              <WhatsNew
                open={news && !locked && !(splash && launch !== 'link')}
                version={Native.version}
                onClose={() => {
                  setNews(false);
                  setSettings({ newsSeen: Native?.version });
                }}
              />
            ) : null}
            {locked ? <Lock onUnlock={unlock} /> : null}
          </Guard>
        )}
        {/* One opening screen over everything, from the first frame until it has faded. */}
        {splash && launch !== 'link' ? (
          <Splash leaving={!held && ready && lockKnown} onGone={splashGone} plain={launch === 'unknown'} />
        ) : null}
      </UidContext.Provider>
    </SafeAreaProvider>
  );
}
