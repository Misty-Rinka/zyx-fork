// Settings › "Send diagnostic data" (off by default). Off or unset: nothing goes to Sentry — no crash reports, no
// black-box logs, no daily device health. JS errors stop at once; native crash reports stay off until the user opts in.
import { useSyncExternalStore } from 'react';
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
  cached = on;
  kvSet(KEY, on);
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
