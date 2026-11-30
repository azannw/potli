/**
 * @format
 */

// Must come first: gives crypto.getRandomValues (secure random) for group codes.
import 'react-native-get-random-values';
import { AppRegistry } from 'react-native';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from './App';
import { name as appName } from './app.json';

// Reminders carry a notification, which Android shows by itself while the app is
// closed. Nothing to do in the background; the handler only has to exist.
setBackgroundMessageHandler(getMessaging(), async () => {});

AppRegistry.registerComponent(appName, () => App);
