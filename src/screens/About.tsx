import React from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { C } from '../theme';
import { Box, Item, Nav, Potli, Screen, T, toast } from '../ui';
import { Native } from '../book/store';
import type { Props } from '../nav';

const EMAIL = 'hi@azanw.com';

/** Who makes Potli and how to reach him: the version, the developer and an email. */
export default function About({ navigation }: Props<'About'>) {
  const version = Native?.version ? `Version ${Native.version}${Native.build ? ` (${Native.build})` : ''}` : '';
  const write = () =>
    Linking.openURL(`mailto:${EMAIL}?subject=${encodeURIComponent(`Potli ${Native?.version ?? ''}`.trim())}`).catch(() => toast(EMAIL));
  return (
    <Screen>
      <Nav back={() => navigation.goBack()} title="About" />
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}>
        <View style={{ alignItems: 'center', paddingTop: 28, paddingBottom: 28, gap: 4 }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: C.fg, alignItems: 'center', justifyContent: 'center' }}>
            <Potli size={38} color={C.on} />
          </View>
          <T v="root" style={{ marginTop: 10, fontSize: 21 }}>
            Potli
          </T>
          {version ? <T v="sub">{version}</T> : null}
        </View>
        <Box>
          <Item label="Developer" value="Azan Waseem" />
          <Item label="Contact" value={EMAIL} chevron onPress={write} />
        </Box>
        <View style={{ flex: 1 }} />
        <T v="sub" style={{ textAlign: 'center', paddingTop: 24, color: C.fg3 }}>
          © 2026 Azan Waseem
        </T>
      </ScrollView>
    </Screen>
  );
}
