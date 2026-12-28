import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { isSupabaseRestricted, noteCloudRestricted } from '../data/cloudNotice';

// Kết nối tới server Supabase của ZYX (project "zyx", Singapore).
// URL và publishable key là thông tin CÔNG KHAI (đóng gói sẵn trong app, ai tải app cũng xem được):
// dữ liệu được bảo vệ bằng quy tắc phân quyền (Row Level Security) trong database, không phải bằng việc giấu key.
// TUYỆT ĐỐI không để secret key / service_role key ở đây.
const SUPABASE_URL = 'https://ykekybcmliysyvqfyytx.supabase.co';
const SUPABASE_KEY = 'sb_publishable_WsvPSq1B93IpX_wMdnXKyA_ZiQ2vkqT';

// Every request made by this client goes through here. When the shared upstream project is restricted
// (e.g. egress quota exceeded), its answers carry a JSON message such as "exceed_egress_quota". The response is
// passed on untouched; the body is only peeked (cloned) on failed responses to raise the friendly notice.
const watchedFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  if (!res.ok) {
    try {
      res
        .clone()
        .text()
        .then((text) => {
          if (text && isSupabaseRestricted(text)) noteCloudRestricted();
        })
        .catch(() => {});
    } catch {
      // response body cannot be cloned here: skip the peek, never break the real request
    }
  }
  return res;
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  global: { fetch: watchedFetch },
  auth: {
    storage: Platform.OS === 'web' ? undefined : AsyncStorage, // nhớ phiên đăng nhập trong máy
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce', // đăng nhập Google qua trình duyệt: server trả về mã, app đổi mã lấy phiên (an toàn hơn)
  },
});

// Google sign-in runs in the in-app browser, so a restriction page shown there never reaches watchedFetch. When that
// flow ends without a code, ask the auth settings endpoint once (fire-and-forget) so the notice can still appear.
export async function probeSupabaseRestriction() {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    if (res.ok) return;
    const text = await res.text();
    if (isSupabaseRestricted(text)) noteCloudRestricted();
  } catch {
    // offline or unreachable: nothing to show, the normal error paths still apply
  }
}

// Chỉ tự gia hạn phiên đăng nhập khi app đang mở trên màn hình (đỡ tốn pin, đúng hướng dẫn của Supabase cho React Native)
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
