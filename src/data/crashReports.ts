// Settings › "Send diagnostic data" (off by default). Off or unset: nothing goes to Sentry — no crash reports, no
// black-box logs, no daily device health. JS errors stop at once; native crash reports stay off until the user opts in.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { kvGet, kvSet } from './db';

const KEY = 'zyx.crashReports';
const subs = new Set<() => void>();
let cached: boolean | null = null;

export function crashReportsOn(): boolean {
  if (cached === null) {
    try {
      cached = kvGet<boolean>(KEY) === true;
    } catch {
      return false; // database not ready yet: stay off until the saved choice can be read
    }
  }
  return cached;
}

export function setCrashReports(on: boolean) {
  const prev = cached;
  cached = on;
  try {
    kvSet(KEY, on);
    // kvSet never throws (db.ts logs and moves on), so read it back: only a saved value may change the switch.
    // (web has no SQLite: there the choice only lives in memory for this session, as before)
    if (Platform.OS !== 'web' && kvGet<boolean>(KEY) !== on) throw new Error('crash report setting was not saved');
  } catch {
    // the setting could not be saved (database not ready / full): keep the previous value so the switch does not lie,
    // and notify subscribers so the toggle UI snaps back to the value that is actually in effect
    cached = prev;
    subs.forEach((f) => f());
    return;
  }
  if (!on) {
    try {
      void (require('@sentry/react-native') as typeof import('@sentry/react-native')).close();
    } catch {}
  } else {
    try {
      (require('../sentry') as typeof import('../sentry')).initSentry();
    } catch {}
  }
  subs.forEach((f) => f());
}

export function useCrashReports(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    crashReportsOn
  );
}
