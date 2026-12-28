// Nhắc nhẹ khi dịch vụ Supabase dùng chung với bản gốc bị hạn chế (vd. hết hạn mức egress).
// Thông báo không chặn gì cả: chỉ là một dải có nút đóng, đóng một lần thì không hiện lại.
// Không nêu con số hạn mức nào — chỉ nói chung là dịch vụ gốc đang bị giới hạn.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { log } from './applog';

const KEY = 'zyx.cloudRestrictedDismissed';

let restricted = false;
let dismissed = false;
const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((l) => l());
}

// Remember a dismissal from an earlier session: a notice closed once stays closed.
AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v !== '1') return;
    dismissed = true;
    if (restricted) {
      restricted = false;
      emit();
    }
  })
  .catch(() => {});

// Responses from a restricted Supabase project carry messages such as
// "exceed_egress_quota", "exceed_cached_egress_quota" or "Service for this project is restricted due to ...".
const RESTRICTED_RE = /exceed_(?:cached_)?egress_quota|service for this project is restricted/i;

export function isSupabaseRestricted(text: string): boolean {
  return RESTRICTED_RE.test(text);
}

// Called wherever a restricted response / error message is seen (src/backend/supabase.ts, src/data/auth.ts).
export function noteCloudRestricted() {
  if (restricted || dismissed) return;
  restricted = true;
  log('ui', 'dịch vụ Supabase gốc đang bị hạn chế → hiện thông báo nhẹ, không chặn phát nhạc');
  emit();
}

export function dismissCloudRestricted() {
  if (dismissed) return;
  dismissed = true;
  restricted = false;
  emit();
  AsyncStorage.setItem(KEY, '1').catch(() => {});
}

export function useCloudRestricted(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => restricted && !dismissed
  );
}
