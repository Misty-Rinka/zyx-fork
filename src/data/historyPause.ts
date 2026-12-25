// Settings › "Incognito Mode" (formerly Pause listening history). While it is on, songs played are not written to the
// play history, so they stay out of Recently played, the Museum, stats, Wrap, Alex's mood and the streak, and out of
// the library backup. Kept on this phone, off by default.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

const KEY = 'zyx:historyPaused';
let paused = false;
const listeners = new Set<() => void>();

function apply(v: boolean) {
  paused = v;
  listeners.forEach((l) => l());
}

AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v === '1') apply(true);
  })
  .catch(() => {});

export const historyPaused = () => paused;

export function setHistoryPaused(v: boolean) {
  apply(v);
  AsyncStorage.setItem(KEY, v ? '1' : '0').catch(() => {});
}

export function useHistoryPaused() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => paused
  );
}
