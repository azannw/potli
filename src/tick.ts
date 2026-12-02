// A light tick under the finger, like the phone's own keyboard. It follows the
// phone's touch feedback setting. The calculator's keys use it.
import { NativeModules } from 'react-native';

const mod: { tick?: () => void } | undefined = NativeModules.Hisaab;

export function tick() {
  mod?.tick?.();
}
