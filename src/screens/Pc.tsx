import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { C, F } from '../theme';
import { Button, Footer, Icon, Nav, Screen, T, toast } from '../ui';
import { Native } from '../book/store';
import { usePc } from '../pc';
import type { Props } from '../nav';

const OFF_WHY: Record<string, string> = {
  idle: 'It turned off because no computer used it for 20 minutes.',
  wifi: 'It turned off because the phone left the Wi-Fi it was on.',
  codes: 'It turned off because a wrong code was typed 15 times.',
  closed: 'It turned off because Potli was closed.',
};

/** "capital A, small b, ..." for a screen reader: the case is half the code. */
const spell = (code: string) => code.split('').map((c) => `${c === c.toUpperCase() ? 'capital' : 'small'} ${c}`).join(', ');

/**
 * PC Manager: a computer on the same Wi-Fi sees and changes entries in a
 * browser, after typing the code shown here. Once on, it keeps working with
 * Potli closed and the screen off, until it is turned off here or from its
 * notification, or turns itself off (20 minutes unused, another Wi-Fi, too
 * many wrong codes).
 */
export default function Pc({ navigation }: Props<'Pc'>) {
  const st = usePc();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'wifi' | 'other' | null>(null);

  const turnOn = () => {
    if (!Native?.pcStart) return;
    setBusy(true);
    setError(null);
    Native.pcStart()
      .catch((e) => setError(e?.code === 'wifi' ? 'wifi' : 'other'))
      .finally(() => setBusy(false));
  };

  const on = !!st?.on && !!st.code;
  const address = on ? `${st.ip}:${st.port}` : '';

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title="PC Manager" />
      <ScrollView contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 20, paddingBottom: 24, gap: 12 }}>
        <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: on ? C.fg : C.s1, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="monitor" size={34} color={on ? C.on : C.fg} stroke={1.6} />
        </View>
        {on ? (
          <>
            <T v="sub" style={{ marginTop: 6 }}>
              On your computer, open this in a browser
            </T>
            <T selectable style={{ fontFamily: F.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3, textAlign: 'center' }}>
              {address}
            </T>
            <Button
              label="Copy address"
              icon="copy"
              kind="sec"
              onPress={() => {
                Clipboard.setString(`http://${address}`);
                toast('Address copied');
              }}
              style={{ paddingHorizontal: 20 }}
            />
            <T v="sub" style={{ marginTop: 14 }}>
              Then type this code
            </T>
            <View style={{ flexDirection: 'row', gap: 8 }} accessible accessibilityLabel={`Code: ${spell(st.code!)}`}>
              {st.code!.split('').map((ch, i) => (
                <View key={i} style={{ width: 50, height: 58, borderRadius: 13, backgroundColor: C.s1, alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ fontFamily: F.semibold, fontSize: 28, lineHeight: 34 }}>{ch}</T>
                </View>
              ))}
            </View>
            <T v="label">Capital and small letters count</T>
            {st.client ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.fg }} />
                <T style={{ color: C.fg2, fontSize: 15 }}>{st.client} is connected</T>
              </View>
            ) : null}
            <T v="label" style={{ textAlign: 'center', lineHeight: 17, maxWidth: 310, marginTop: 10 }}>
              It keeps working with Potli closed and the screen off. It turns itself off after 20 minutes with no computer, when the phone leaves this Wi-Fi, or after 15 wrong codes.
            </T>
          </>
        ) : (
          <>
            <T style={{ fontFamily: F.semibold, fontSize: 18, marginTop: 6 }}>{error === 'wifi' ? 'Connect to Wi-Fi first' : 'PC Manager is off'}</T>
            <T v="sub" style={{ textAlign: 'center', lineHeight: 19, maxWidth: 310 }}>
              {error === 'wifi'
                ? 'The phone and the computer must be on the same Wi-Fi.'
                : error === 'other'
                  ? 'It did not start. Try again.'
                  : st?.off
                    ? OFF_WHY[st.off]
                    : 'Turn it on to see and change your entries in a browser, on a computer on the same Wi-Fi.'}
            </T>
          </>
        )}
      </ScrollView>
      <Footer>
        {on ? (
          <Button label="Turn off" kind="sec" onPress={() => Native?.pcStop?.()} style={{ flex: 1 }} />
        ) : (
          <Button label={busy ? 'Turning on' : 'Turn on'} disabled={busy} onPress={turnOn} style={{ flex: 1 }} />
        )}
      </Footer>
    </Screen>
  );
}
