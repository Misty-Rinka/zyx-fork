import React, { useState } from 'react';
import { mono } from '../theme/skin';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import type { Track } from '../data/mock';
import { Grey, GreyBox, greyOn } from './kit/Img';
import { localCover } from '../data/downloads';

// Ảnh video YouTube: i.ytimg.com/vi/<id>/<tên>.jpg (default, mqdefault, hqdefault, sddefault...)
const YT_VIDEO = /^(https?:\/\/i\d?\.ytimg\.com\/vi(?:_webp)?\/[^/]+)\/[^/?]+\.(?:jpg|webp)(?:\?.*)?$/;

// Các link ảnh nên thử, tốt nhất trước. Ảnh nào lỗi (video không có bản đó) thì Cover tự chuyển sang link sau.
export function thumbCandidates(url: string, size: number): string[] {
  const m = url.match(YT_VIDEO);
  if (m) {
    const base = m[1].replace('/vi_webp/', '/vi/');
    // hq720 và maxresdefault là ảnh 16:9 không viền đen, cắt vuông vẫn nét. hqdefault luôn có nhưng nhỏ và có viền đen.
    // Ảnh nhỏ: dùng mqdefault (16:9, không có viền đen) thay vì hqdefault (4:3, có 2 viền đen trên dưới)
    return size >= 300
      ? [`${base}/hq720.jpg`, `${base}/maxresdefault.jpg`, `${base}/hqdefault.jpg`]
      : [`${base}/mqdefault.jpg`, `${base}/hq720.jpg`, `${base}/hqdefault.jpg`];
  }
  // Ảnh YouTube Music có đoạn =w120-h120 (hoặc =s120). Đặt w và h bằng nhau thì server tự cắt giữa thành hình vuông.
  if (/=(w\d+-h\d+|s\d+)/.test(url)) return [url.replace(/=(w\d+-h\d+|s\d+)/, `=w${size}-h${size}`), url];
  return [url];
}

export function bigThumb(url: string, size: number) {
  return thumbCandidates(url, size)[0];
}

// Tải trước ảnh (ví dụ ảnh các playlist của trang vừa tải xong) vào bộ nhớ đệm của expo-image
export function prefetchThumbs(urls: (string | undefined)[], size: number) {
  const list = urls.filter((u): u is string => !!u).map((u) => thumbCandidates(u, size)[0]);
  if (list.length) Image.prefetch(list, 'memory-disk').catch(() => {});
}

// Which candidate link actually loaded (bounded, oldest dropped first): list tiles remount all the time, and without
// this every Remount started again from a link that is known to fail and flashed the fallback through onError
const WORKING = new Map<string, number>();
const WORKING_MAX = 300;
const workingKey = (url: string, size: number, local: boolean) => `${size}|${local ? 'L' : 'n'}|${url}`;
function rememberWorking(key: string, i: number) {
  WORKING.delete(key);
  WORKING.set(key, i);
  while (WORKING.size > WORKING_MAX) {
    const oldest = WORKING.keys().next().value;
    if (oldest === undefined) break;
    WORKING.delete(oldest);
  }
}

// Ảnh có dự phòng: link đầu lỗi thì thử link sau.
// Dùng expo-image: lưu ảnh vào bộ nhớ + ổ đĩa (mở lại trang / mở lại app là hiện ngay, không tải lại),
// giải mã ảnh ở luồng nền, và hiện mờ dần thay vì bật ra
export function SmartImage({ url, size, style, blurRadius, fit = 'cover' }: { url: string; size: number; style?: any; blurRadius?: number; fit?: 'cover' | 'contain' }) {
  // 13/12: a downloaded song keeps its cover as a file. Big pictures (the players) use it first, so they show with no
  // network; small ones keep their light network size and only fall back to the file
  const local = localCover(url);
  const net = thumbCandidates(url, size);
  const list = !local ? net : size >= 300 ? [local, ...net] : [...net, local];
  const key = workingKey(url, size, !!local);
  const best = () => Math.min(WORKING.get(key) ?? 0, list.length - 1);
  const [state, setState] = useState(() => ({ url, i: best() }));
  const i = state.url === url ? Math.min(state.i, list.length - 1) : best(); // đổi bài thì bắt đầu lại từ link tốt nhất
  const grey = greyOn(); // Minimal: the picture loses its colour (kit/Img.tsx)
  const pic = (
    <Image
      source={{ uri: list[i] }}
      contentFit={fit}
      cachePolicy="memory-disk"
      transition={160}
      recyclingKey={url}
      blurRadius={blurRadius}
      style={grey ? StyleSheet.absoluteFill : style}
      onLoad={() => rememberWorking(key, i)}
      onError={() => i < list.length - 1 && setState({ url, i: i + 1 })}
    />
  );
  return grey ? <GreyBox style={style}>{pic}</GreyBox> : pic;
}

// Ảnh bìa của bài đang phát: có ảnh thì hiện ảnh, chưa có thì hiện màu nền + children (icon).
export function Cover({ track, size, style, children }: { track: Track; size?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  return (
    <View style={[{ backgroundColor: mono(track.color), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, style]}>
      {track.thumb ? (
        size ? (
          <SmartImage url={track.thumb} size={size} style={{ width: '100%', height: '100%' }} />
        ) : (
          <>
            <Image source={{ uri: track.thumb }} contentFit="cover" cachePolicy="memory-disk" style={{ width: '100%', height: '100%' }} />
            <Grey />
          </>
        )
      ) : (
        children
      )}
    </View>
  );
}
