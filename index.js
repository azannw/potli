/**
 * @format
 */

// Must come first: gives crypto.getRandomValues (secure random) for group codes.
import 'react-native-get-random-values';
import { AppRegistry, NativeModules } from 'react-native';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from './App';
import { name as appName } from './app.json';

// Reminders carry a notification, which Android shows by itself while the app is
// closed. A new version is data only: the app shows its own notice for it.
setBackgroundMessageHandler(getMessaging(), async (msg) => {
  if (msg?.data?.type === 'update' && typeof msg.data.tag === 'string') {
    await NativeModules.Hisaab?.updateAnnounce?.(msg.data.tag);
  }
});

AppRegistry.registerComponent(appName, () => App);
