// Every vibration in the app goes through here (23/12), so one switch (Settings › Playback › Haptics) turns them all off.
// Same names as expo-haptics: import this file instead of the library. Kept on this phone only, on by default.
// Android: impact / selection / notification go through the Vibrator and need VIBRATE. Many OEMs ignore those
// simulated pulses, so this file uses performAndroidHapticsAsync (the device haptic engine) on Android.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Lib from 'expo-haptics';

const KEY = 'zyx:hapticsOff';
let off = false;
const listeners = new Set<() => void>();
const apply = (v: boolean) => {
  off = v;
  listeners.forEach((l) => l());
};
AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v === '1') apply(true);
  })
  .catch(() => {});

export function setHaptics(on: boolean) {
  apply(!on);
  AsyncStorage.setItem(KEY, on ? '0' : '1').catch(() => {});
  if (on) void selectionAsync().catch(() => {});
}
export const useHaptics = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => !off
  );

export const ImpactFeedbackStyle = Lib.ImpactFeedbackStyle;
export const NotificationFeedbackType = Lib.NotificationFeedbackType;
export const AndroidHaptics = Lib.AndroidHaptics;

const run = (f: () => Promise<void>) => {
  if (off) return Promise.resolve();
  return f().catch(() => {});
};

async function androidOr(type: Lib.AndroidHaptics, fallback: () => Promise<void>) {
  if (Platform.OS === 'android') {
    try {
      await Lib.performAndroidHapticsAsync(type);
      return;
    } catch {
      // fall through to the Vibrator path
    }
  }
  await fallback().catch(() => {});
}

export const selectionAsync = () =>
  run(() => androidOr(Lib.AndroidHaptics.Segment_Tick, () => Lib.selectionAsync()));

export const impactAsync = (s?: Lib.ImpactFeedbackStyle) =>
  run(() => {
    const style = s ?? Lib.ImpactFeedbackStyle.Medium;
    const android =
      style === Lib.ImpactFeedbackStyle.Heavy || style === Lib.ImpactFeedbackStyle.Rigid
        ? Lib.AndroidHaptics.Long_Press
        : style === Lib.ImpactFeedbackStyle.Medium
          ? Lib.AndroidHaptics.Confirm
          : Lib.AndroidHaptics.Virtual_Key;
    return androidOr(android, () => Lib.impactAsync(style));
  });

export const notificationAsync = (t?: Lib.NotificationFeedbackType) =>
  run(() => {
    const type = t ?? Lib.NotificationFeedbackType.Success;
    const android = type === Lib.NotificationFeedbackType.Error || type === Lib.NotificationFeedbackType.Warning ? Lib.AndroidHaptics.Reject : Lib.AndroidHaptics.Confirm;
    return androidOr(android, () => Lib.notificationAsync(type));
  });
