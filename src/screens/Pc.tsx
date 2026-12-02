import React, { useEffect, useState } from 'react';
import { DeviceEventEmitter, ScrollView, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { C, F } from '../theme';
import { Button, Footer, Icon, Nav, Screen, T, toast } from '../ui';
import { Native } from '../book/store';
import { browserName, listenPc } from '../pc';
import type { Props } from '../nav';

type Info = { ip: string; port: number; code: string };

/**
 * PC Manager: while this screen is open, a computer on the same Wi-Fi can see
 * and change entries in a browser, after typing the code shown here. Leaving
 * the screen stops it.
 */
export default function Pc({ navigation }: Props<'Pc'>) {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<'wifi' | 'other' | null>(null);
  const [client, setClient] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    const stopAnswering = listenPc();
    const onCode = DeviceEventEmitter.addListener('pcCode', (code: string) => {
      setInfo((i) => (i ? { ...i, code } : i));
      toast('A wrong code was typed 5 times. Use the new code.');
    });
    const onClient = DeviceEventEmitter.addListener('pcClient', (ua: string) => setClient(browserName(ua)));
    Native?.pcStart?.()
      .then((i) => live && setInfo(i))
      .catch((e) => live && setError(e?.code === 'wifi' ? 'wifi' : 'other'));
    return () => {
      live = false;
      stopAnswering();
      onCode.remove();
      onClient.remove();
      Native?.pcStop?.();
    };
  }, [attempt]);

  const address = info ? `http://${info.ip}:${info.port}` : '';

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title="PC Manager" />
      <ScrollView contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 20, paddingBottom: 24, gap: 12 }}>
        <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: C.s1, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="monitor" size={34} color={C.fg} stroke={1.6} />
        </View>
        {error ? (
          <>
            <T style={{ fontFamily: F.semibold, fontSize: 18, marginTop: 6 }}>{error === 'wifi' ? 'Connect to Wi-Fi first' : 'PC Manager did not start'}</T>
            <T v="sub" style={{ textAlign: 'center', lineHeight: 19, maxWidth: 300 }}>
              {error === 'wifi' ? 'The phone and the computer must be on the same Wi-Fi.' : 'Close this screen and open it again.'}
            </T>
          </>
        ) : info ? (
          <>
            <T v="sub" style={{ marginTop: 6 }}>
              On your computer, open this in a browser
            </T>
            <T selectable style={{ fontFamily: F.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, textAlign: 'center' }}>
              {address.replace('http://', '')}
            </T>
            <Button
              label="Copy address"
              icon="copy"
              kind="sec"
              onPress={() => {
                Clipboard.setString(address);
                toast('Address copied');
              }}
              style={{ paddingHorizontal: 20 }}
            />
            <T v="sub" style={{ marginTop: 14 }}>
              Then type this code
            </T>
            <View style={{ flexDirection: 'row', gap: 8 }} accessible accessibilityLabel={`Code ${info.code.split('').join(' ')}`}>
              {info.code.split('').map((d, i) => (
                <View key={i} style={{ width: 50, height: 58, borderRadius: 13, backgroundColor: C.s1, alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ fontFamily: F.semibold, fontSize: 28, lineHeight: 34 }}>{d}</T>
                </View>
              ))}
            </View>
            {client ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.fg }} />
                <T style={{ color: C.fg2, fontSize: 15 }}>{client} is connected</T>
              </View>
            ) : null}
            <T v="label" style={{ textAlign: 'center', lineHeight: 17, maxWidth: 300, marginTop: 10 }}>
              Same Wi-Fi only. Without the code nobody else on it can open Potli. It stops when you leave this screen.
            </T>
          </>
        ) : (
          <T v="sub" style={{ marginTop: 6 }}>
            Starting
          </T>
        )}
      </ScrollView>
      <Footer>
        {error ? (
          <Button label="Try again" onPress={() => setAttempt((a) => a + 1)} style={{ flex: 1 }} />
        ) : (
          <Button label="Stop" kind="sec" onPress={() => navigation.goBack()} style={{ flex: 1 }} />
        )}
      </Footer>
    </Screen>
  );
}
