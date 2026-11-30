import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StatusBar, View } from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  createNavigationContainerRef,
  DarkTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  getInitialNotification,
  getMessaging,
  onMessage,
  onNotificationOpenedApp,
} from '@react-native-firebase/messaging';
import { C, F } from './src/theme';
import { useUid } from './src/data';
import { Logo, T } from './src/ui';
import type { Stack } from './src/nav';
import Home from './src/screens/Home';
import NewGroup from './src/screens/NewGroup';
import Invite from './src/screens/Invite';
import Join from './src/screens/Join';
import Who from './src/screens/Who';
import Group from './src/screens/Group';
import Expense from './src/screens/Expense';
import Settle from './src/screens/Settle';
import Pay from './src/screens/Pay';

const Nav = createNativeStackNavigator<Stack>();
const nav = createNavigationContainerRef<Stack>();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: C.bg,
    card: C.bg,
    text: C.fg,
    border: C.line,
    primary: C.fg,
  },
};

function Splash({ error }: { error: string | null }) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: C.bg,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        gap: 20,
      }}
    >
      <Logo size={64} />
      {error ? (
        <T
          v="body"
          style={{ color: C.mute, textAlign: 'center', lineHeight: 24 }}
        >
          {error}
        </T>
      ) : null}
    </View>
  );
}

type Note = { title: string; body: string; gid?: string };

/** A reminder that arrives while the app is open: Android shows nothing then, so the app does. */
function Banner({ note, onPress }: { note: Note; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{
        position: 'absolute',
        top: insets.top + 8,
        left: 12,
        right: 12,
        backgroundColor: C.card2,
        borderRadius: 18,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: C.line2,
      }}
    >
      <T v="bodyMedium" style={{ fontFamily: F.semibold }} numberOfLines={1}>
        {note.title}
      </T>
      {note.body ? (
        <T v="meta" numberOfLines={1}>
          {note.body}
        </T>
      ) : null}
    </Pressable>
  );
}

/** If a screen ever throws, show a way back instead of a blank app. */
class Guard extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: C.bg,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 32,
          gap: 20,
        }}
      >
        <Logo size={64} />
        <T v="body" style={{ color: C.mute, textAlign: 'center' }}>
          Something went wrong.
        </T>
        <Pressable
          onPress={() => this.setState({ failed: false })}
          accessibilityRole="button"
          style={{
            height: 48,
            paddingHorizontal: 28,
            borderRadius: 24,
            backgroundColor: C.fg,
            justifyContent: 'center',
          }}
        >
          <T v="button" style={{ color: C.on }}>
            Try again
          </T>
        </Pressable>
      </View>
    );
  }
}

function openGroup(gid?: string) {
  if (!gid || !nav.isReady()) return;
  // A fresh stack, so Back from the group always lands on Groups and never on a copy.
  nav.reset({
    index: 1,
    routes: [{ name: 'Home' }, { name: 'Group', params: { gid } }],
  });
}

export default function App() {
  const { uid, error } = useUid();
  const [note, setNote] = useState<Note | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!uid) return;
    const m = getMessaging();
    const offMessage = onMessage(m, msg => {
      const n = msg.notification;
      if (!n?.title) return;
      setNote({
        title: n.title,
        body: n.body ?? '',
        gid: msg.data?.gid as string | undefined,
      });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setNote(null), 5000);
    });
    const offOpened = onNotificationOpenedApp(m, msg =>
      openGroup(msg.data?.gid as string | undefined),
    );
    return () => {
      offMessage();
      offOpened();
    };
  }, [uid]);

  // Opened from a reminder while the app was closed: go to that group once navigation is up.
  const onReady = () => {
    getInitialNotification(getMessaging())
      .then(msg => openGroup(msg?.data?.gid as string | undefined))
      .catch(() => {});
  };

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      {uid ? (
        <Guard>
          <NavigationContainer ref={nav} theme={theme} onReady={onReady}>
            <Nav.Navigator
              screenOptions={{
                headerShown: false,
                animation: 'slide_from_right',
                contentStyle: { backgroundColor: C.bg },
              }}
            >
              <Nav.Screen name="Home" component={Home} />
              <Nav.Screen name="NewGroup" component={NewGroup} />
              <Nav.Screen name="Invite" component={Invite} />
              <Nav.Screen name="Join" component={Join} />
              <Nav.Screen name="Who" component={Who} />
              <Nav.Screen name="Group" component={Group} />
              <Nav.Screen
                name="Expense"
                component={Expense}
                options={{ animation: 'slide_from_bottom' }}
              />
              <Nav.Screen name="Settle" component={Settle} />
              <Nav.Screen
                name="Pay"
                component={Pay}
                options={{ animation: 'slide_from_bottom' }}
              />
            </Nav.Navigator>
          </NavigationContainer>
        </Guard>
      ) : (
        <Splash error={error} />
      )}
      {note ? (
        <Banner
          note={note}
          onPress={() => {
            setNote(null);
            openGroup(note.gid);
          }}
        />
      ) : null}
    </SafeAreaProvider>
  );
}
