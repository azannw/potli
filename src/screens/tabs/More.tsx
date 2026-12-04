import React, { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, PermissionsAndroid, Platform, Pressable, ScrollView, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { C, F } from '../../theme';
import { Box, Button, Choices, Item, Nav, Screen, Sheet, Switch, T, toast } from '../../ui';
import { cleanBook, getBook, importMoneyManager, ingestCaptures, Native, replaceBook, saveNow, setSettings, useBook } from '../../book/store';
import { importMm, type MmData } from '../../book/mm';
import { buildXlsx } from '../../book/export';
import { shortDate, sortTxns, today } from '../../book/calc';
import type { Stack } from '../../nav';
import { usePc } from '../../pc';
import { newsFor, WhatsNew } from '../../news';

const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

export function timeLabel([h, m]: [number, number]) {
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

const TIMES: Array<[number, number]> = [];
for (let h = 18; h <= 23; h++) for (const m of [0, 30]) TIMES.push([h, m]);

/** Android 13+ asks once; returns whether the app may post notifications. */
async function allowNotifications(): Promise<boolean> {
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (r !== PermissionsAndroid.RESULTS.GRANTED) {
      const ok = (await Native?.notificationsAllowed()) ?? false;
      if (!ok) {
        Alert.alert('Notifications are off', 'Turn on notifications for Potli in the phone settings.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Settings', onPress: () => Native?.openNotificationSettings() },
        ]);
      }
      return ok;
    }
    return true;
  }
  const ok = (await Native?.notificationsAllowed()) ?? true;
  if (!ok) {
    Alert.alert('Notifications are off', 'Turn on notifications for Potli in the phone settings.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Settings', onPress: () => Native?.openNotificationSettings() },
    ]);
  }
  return ok;
}

// Smaller suits a phone whose own text is already large; Money Manager's rows are about this size.
const SIZES = [
  { key: 0.9, label: 'Smaller' },
  { key: 1, label: 'Default' },
  { key: 1.1, label: 'Larger' },
];

export default function More({ navigation }: { navigation: NativeStackNavigationProp<Stack, 'Main'> }) {
  const book = useBook();
  const s = book.settings;
  const [sheet, setSheet] = useState<null | 'reminder' | 'start' | 'groups' | 'capture' | 'text' | 'news'>(null);
  // Text size lives on the phone, outside the book: it is read before anything else starts.
  const [size, setSize] = useState(1);
  useEffect(() => {
    Native?.textSize?.().then(setSize).catch(() => {});
  }, []);
  const sizeName = SIZES.find((z) => Math.abs(z.key - size) < 0.01)?.label ?? 'Default';
  const pc = usePc();
  // Sent to the phone settings for notification access: on return, turn it on if allowed.
  const askedAccess = useRef(false);

  // Bank texts come whole from the SMS itself: Android hides a text thread's
  // notification from apps once it holds an OTP. Without it, notifications still work.
  const askSms = async () => {
    if (Platform.OS !== 'android') return;
    try {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS);
    } catch {
      // refused or restricted: notifications alone
    }
  };

  // Save where I spend: location while Potli is open; for bank alerts that come
  // while it is closed, Android also needs "Allow all the time".
  const togglePlace = async (on: boolean) => {
    if (!on) {
      setSettings({ place: false });
      return;
    }
    if (Platform.OS !== 'android') return;
    const fine = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
    const coarse = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
    const res = await PermissionsAndroid.requestMultiple([fine, coarse]).catch(() => null);
    if (!res || (res[fine] !== 'granted' && res[coarse] !== 'granted')) {
      Alert.alert('Location is off for Potli', 'Allow location in the phone settings to save where you spend.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => Native?.openAppInfo?.() },
      ]);
      return;
    }
    setSettings({ place: true });
    if (s.capture && (await Native?.locationAccess?.()) === 'foreground') {
      Alert.alert('Bank alerts too?', 'Alerts often come while Potli is closed. To save their place as well, choose Allow all the time.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Choose', onPress: () => PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION).catch(() => {}) },
      ]);
    }
  };

  const toggleCapture = async (on: boolean) => {
    if (!on) {
      setSettings({ capture: false });
      return;
    }
    if (await Native?.captureAccess?.()) {
      await askSms();
      setSettings({ capture: true });
      ingestCaptures();
    } else setSheet('capture');
  };

  useEffect(() => {
    const sub = AppState.addEventListener('change', async (st) => {
      if (st !== 'active' || !askedAccess.current) return;
      askedAccess.current = false;
      if (await Native?.captureAccess?.()) {
        setSheet(null);
        await askSms();
        setSettings({ capture: true });
        toast('Recording from notifications');
      }
    });
    return () => sub.remove();
  }, []);

  const toggleQuick = async (on: boolean) => {
    if (on && !(await allowNotifications())) return;
    setSettings({ quickAdd: on });
  };

  const toggleLock = async (on: boolean) => {
    if (!Native) return;
    if (on && !(await Native.canLock())) {
      Alert.alert('No screen lock on this phone', 'Set a fingerprint, face or PIN in the phone settings first.');
      return;
    }
    const ok = await Native.unlock(on ? 'Turn on app lock' : 'Turn off app lock');
    if (ok) setSettings({ lock: on });
  };

  // Asks GitHub now, even if the app checked a moment ago.
  const [checking, setChecking] = useState(false);
  const checkUpdates = async () => {
    if (checking || !Native?.updateCheck) return;
    setChecking(true);
    const found = await Native.updateCheck(true).catch(() => undefined);
    setChecking(false);
    if (found === undefined) toast('Could not check. Check your internet.');
    else if (found) toast(`Potli ${found.version} is out`, { label: 'Get it', onPress: () => Linking.openURL(found.url).catch(() => {}) });
    else toast('You have the latest Potli');
  };

  const backup = async () => {
    try {
      const ok = await Native?.saveAs(`potli-backup-${today()}.json`, 'application/json', JSON.stringify(getBook()));
      if (ok) toast('Backup saved');
    } catch {
      toast('Could not save the backup');
    }
  };

  // One button for both kinds of backup: Potli's own replaces everything, Money Manager's adds to it.
  const restore = async () => {
    let file: { kind: 'mm' | 'text'; text: string } | null = null;
    try {
      file = (await Native?.openBackup()) ?? null;
    } catch (e) {
      if ((e as { code?: string })?.code === 'not-mm') notABackup();
      else toast('Could not open that file');
      return;
    }
    if (!file) return;
    if (file.kind === 'mm') return fromMoneyManager(file.text);
    let next = null;
    try {
      next = cleanBook(JSON.parse(file.text));
    } catch {
      next = null;
    }
    if (!next) return notABackup();
    const list = sortTxns(next.txns);
    const span = list.length ? ` from ${shortDate(list[list.length - 1].date)} to ${shortDate(list[0].date)}` : '';
    const restored = next;
    Alert.alert(
      'Replace everything on this phone?',
      `The backup has ${list.length} ${list.length === 1 ? 'entry' : 'entries'}${span} and ${restored.accounts.length} accounts. Entries on this phone now are replaced. Groups are not touched.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          style: 'destructive',
          onPress: () => {
            replaceBook(restored);
            toast('Backup restored');
          },
        },
      ],
    );
  };

  const notABackup = () =>
    Alert.alert(
      'Not a backup',
      'Pick a file made with Back up in Potli, or a Money Manager backup (.mmbak: in Money Manager, More, then Backup).',
    );

  // A Money Manager backup: its accounts, categories and entries are added, never replaced.
  const fromMoneyManager = (text: string) => {
    let data: MmData;
    try {
      data = JSON.parse(text);
    } catch {
      toast('Could not read that file');
      return;
    }
    // A look first, without changing anything: what the backup would add.
    const look = importMm(getBook(), data, Date.now());
    if (!look.entries && !look.accounts && !look.cats) {
      toast(look.again ? 'Already imported: nothing new in that backup' : 'Nothing to import in that backup');
      return;
    }
    const more = [
      look.again ? `${look.again} are here already.` : '',
      look.foreign ? `${look.foreign} not in rupees are left out.` : '',
      look.skipped ? `${look.skipped} could not be read.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    Alert.alert(
      'Add from Money Manager?',
      `${look.entries.toLocaleString('en-US')} ${look.entries === 1 ? 'entry' : 'entries'}, ${look.accounts} new ${look.accounts === 1 ? 'account' : 'accounts'} and ${look.cats} new ${look.cats === 1 ? 'category' : 'categories'}. Your entries here stay.${more ? ` ${more}` : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Add',
          onPress: async () => {
            const out = await importMoneyManager(data);
            toast(`Added ${out.entries} ${out.entries === 1 ? 'entry' : 'entries'} from Money Manager`);
          },
        },
      ],
    );
  };

  const exportXlsx = async () => {
    if (!getBook().txns.length) {
      toast('No entries to export yet');
      return;
    }
    try {
      const ok = await Native?.saveZipAs(
        `potli-${today()}.xlsx`,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buildXlsx(getBook()),
      );
      if (ok) toast('Excel file saved');
    } catch {
      toast('Could not save the file');
    }
  };

  return (
    <Screen>
      <Nav root title="More" />
      <ScrollView contentContainerStyle={{ paddingTop: 4, paddingBottom: 32, gap: 14 }}>
        <Box>
          <Item label="How to use" sub="A guide to every part of Potli" strong chevron onPress={() => navigation.navigate('Guide')} />
        </Box>
        <Box>
          <Item label="Categories" strong chevron onPress={() => navigation.navigate('Categories')} />
          <Item label="Budget" strong chevron onPress={() => navigation.navigate('Budget')} />
          <Item label="Repeating and favourites" strong chevron onPress={() => navigation.navigate('Repeats')} />
          <Item label="Month starts on" value={ord(s.monthStart)} chevron onPress={() => setSheet('start')} />
          <Item
            label="Carry over what is left"
            sub="Each month starts with last month's leftover"
            onPress={() => setSettings({ carry: !s.carry })}
            right={<Switch on={!!s.carry} onChange={(v) => setSettings({ carry: v })} a11y="Carry over what is left" />}
          />
        </Box>
        <Box>
          <Item
            label="Quick add in notifications"
            onPress={() => toggleQuick(!s.quickAdd)}
            right={<Switch on={s.quickAdd} onChange={toggleQuick} a11y="Quick add in notifications" />}
          />
          <Item label="Daily reminder" value={s.reminder ? timeLabel(s.remindAt) : 'Off'} chevron onPress={() => setSheet('reminder')} />
        </Box>
        <Box>
          <Item
            label="Record from notifications"
            sub="Bank and wallet alerts, on this phone only"
            onPress={() => toggleCapture(!s.capture)}
            right={<Switch on={!!s.capture} onChange={toggleCapture} a11y="Record from notifications" />}
          />
          {s.capture ? (
            <Item
              label="Add them by themselves"
              sub={s.captureManual ? 'Off: each one waits in your list with a dot' : 'On: added with a dot, for you to check later'}
              onPress={() => setSettings({ captureManual: !s.captureManual })}
              right={<Switch on={!s.captureManual} onChange={(v) => setSettings({ captureManual: !v })} a11y="Add alerts by themselves" />}
            />
          ) : null}
          {s.capture ? (
            <Item
              label="ATM cash to Cash"
              sub={s.atmToCash ? "A transfer to Cash; another bank's fee is bank charges" : 'Off: a withdrawal is spending'}
              onPress={() => setSettings({ atmToCash: !s.atmToCash })}
              right={<Switch on={!!s.atmToCash} onChange={(v) => setSettings({ atmToCash: v })} a11y="ATM cash to Cash" />}
            />
          ) : null}
          <Item
            label="Save where I spend"
            sub="The place goes with each entry, on this phone only"
            onPress={() => togglePlace(!s.place)}
            right={<Switch on={!!s.place} onChange={togglePlace} a11y="Save where I spend" />}
          />
        </Box>
        <Box>
          <Item
            label="PC Manager"
            sub="Use Potli on a computer over Wi-Fi"
            value={pc?.on ? 'On' : 'Off'}
            chevron
            onPress={() => navigation.navigate('Pc')}
          />
        </Box>
        <Box>
          <Item label="App lock" onPress={() => toggleLock(!s.lock)} right={<Switch on={s.lock} onChange={toggleLock} a11y="App lock" />} />
          <Item label="Text size" value={sizeName} chevron onPress={() => setSheet('text')} />
          <Item label="Groups opens" value={s.groupsList ? 'All groups' : 'Last group'} chevron onPress={() => setSheet('groups')} />
        </Box>
        {/* Actions, not pages: no chevrons. Restore replaces everything, so it comes last. */}
        <Box>
          <Item label="Back up" strong onPress={backup} />
          <Item label="Export to Excel" strong onPress={exportXlsx} />
          <Item label="Restore from a backup" strong onPress={restore} />
        </Box>
        <T v="label" style={{ paddingHorizontal: 16, lineHeight: 18 }}>
          Accounts and entries stay on this phone. Only groups use the internet. Back up before you uninstall the app.
        </T>
        <Box>
          <Item label="Check for updates" value={checking ? 'Checking…' : Native?.version} onPress={checkUpdates} />
          {newsFor(Native?.version) ? <Item label="What's new" chevron onPress={() => setSheet('news')} /> : null}
          <Item label="About" chevron onPress={() => navigation.navigate('About')} />
        </Box>
        <T v="label" style={{ textAlign: 'center' }}>
          {`Potli${Native?.version ? ` ${Native.version}` : ''} · Made by Azan Waseem`}
        </T>
      </ScrollView>

      {Native?.version ? <WhatsNew open={sheet === 'news'} version={Native.version} onClose={() => setSheet(null)} /> : null}
      <Sheet open={sheet === 'reminder'} onClose={() => setSheet(null)} title="Daily reminder">
        <T v="sub" style={{ paddingHorizontal: 16, paddingBottom: 6, lineHeight: 18 }}>
          Only on days you have added nothing.
        </T>
        <ScrollView style={{ maxHeight: 420 }}>
          <Choices
            items={[
              { key: 'off', label: 'Off' },
              ...TIMES.map((t) => ({ key: `${t[0]}:${t[1]}`, label: timeLabel(t) })),
            ]}
            value={s.reminder ? `${s.remindAt[0]}:${s.remindAt[1]}` : 'off'}
            onPick={async (k) => {
              setSheet(null);
              if (k === 'off') {
                setSettings({ reminder: false });
                return;
              }
              if (!(await allowNotifications())) return;
              const [h, m] = String(k).split(':').map(Number);
              setSettings({ reminder: true, remindAt: [h, m] });
            }}
          />
        </ScrollView>
      </Sheet>

      <Sheet open={sheet === 'capture'} onClose={() => setSheet(null)} title="Allow notification access">
        <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 14 }}>
          <T v="sub" style={{ lineHeight: 19 }}>
            Potli reads payment alerts and bank texts, and adds them for you. Nothing leaves this phone.
          </T>
          <Button
            label="Open settings"
            onPress={() => {
              askedAccess.current = true;
              Native?.openCaptureAccess?.();
            }}
          />
          <T v="sub" style={{ lineHeight: 19, color: C.fg3 }}>
            Switch greyed out? Open App info, tap ⋮, then Allow restricted settings.
          </T>
          <Button
            label="App info"
            kind="sec"
            onPress={() => {
              askedAccess.current = true;
              Native?.openAppInfo?.();
            }}
          />
        </View>
      </Sheet>

      <Sheet open={sheet === 'text'} onClose={() => setSheet(null)} title="Text size">
        <T v="sub" style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          Potli opens again to change it.
        </T>
        <Choices
          items={SIZES}
          value={SIZES.find((z) => Math.abs(z.key - size) < 0.01)?.key ?? 1}
          onPick={async (k) => {
            setSheet(null);
            if (Math.abs(k - size) < 0.01) return;
            await saveNow();
            Native?.setTextSize?.(k);
          }}
        />
      </Sheet>

      <Sheet open={sheet === 'groups'} onClose={() => setSheet(null)} title="Groups opens">
        <Choices
          items={[
            { key: 'last', label: 'Last group', sub: 'Or your only group' },
            { key: 'list', label: 'All groups' },
          ]}
          value={s.groupsList ? 'list' : 'last'}
          onPick={(k) => {
            setSheet(null);
            setSettings({ groupsList: k === 'list' });
          }}
        />
      </Sheet>

      <Sheet open={sheet === 'start'} onClose={() => setSheet(null)} title="Month starts on">
        <T v="sub" style={{ paddingHorizontal: 16, paddingBottom: 10, lineHeight: 18 }}>
          For a salary on the 25th, pick the 25th: the month then runs from the 25th to the 24th.
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 9, paddingBottom: 4 }}>
          {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => {
            const on = d === s.monthStart;
            return (
              <View key={d} style={{ width: `${100 / 7}%`, padding: 3 }}>
                <Pressable
                  onPress={() => {
                    setSettings({ monthStart: d });
                    setSheet(null);
                  }}
                  accessibilityLabel={ord(d)}
                  style={({ pressed }) => [
                    { height: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.fg : C.s2 },
                    pressed && !on && { backgroundColor: C.line2 },
                  ]}>
                  <T style={{ fontSize: 15, color: on ? C.on : C.fg, fontFamily: on ? F.semibold : F.regular }}>{d}</T>
                </Pressable>
              </View>
            );
          })}
        </View>
      </Sheet>
    </Screen>
  );
}
