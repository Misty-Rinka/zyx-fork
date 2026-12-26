import { useCallback, useEffect, useRef, useState } from 'react';
import { applyPatch, fetchPosts, onPostPatch } from '../data/community';
import type { Post } from '../data/social';

// Feed order (redesign 07/12): posts with more engagement first, not friends first. Each page the server sends is
// ordered by likes + comments + reposts, softened by age, so a new post with a little engagement still rises
const scoreAt = (p: Post, now: number) => {
  const hours = Math.max(0, (now - (p.itemTime ?? p.createdAt)) / 3600_000);
  return (1 + p.likes + 2 * (p.comments ?? 0) + 1.5 * (p.reposts ?? 0)) / Math.pow(hours + 2, 1.2);
};
export const rankPage = (l: Post[]) => {
  if (l.length < 2) return [...l];
  // score once per post (one `now` for the whole page), and skip the sort when the page already arrives ranked
  const now = Date.now();
  const scores = new Map<Post, number>();
  const sc = (p: Post) => {
    let v = scores.get(p);
    if (v === undefined) {
      v = scoreAt(p, now);
      scores.set(p, v);
    }
    return v;
  };
  let ranked = true;
  for (let i = 1; i < l.length; i++) {
    if (sc(l[i - 1]) < sc(l[i])) {
      ranked = false;
      break;
    }
  }
  if (ranked) return [...l];
  return [...l].sort((a, b) => sc(b) - sc(a));
};

// Một bài có thể xuất hiện nhiều lần trên bảng tin (bài gốc + mỗi lượt đăng lại)
export const feedKey = (p: Post) => `${p.id}:${p.repostedBy?.id ?? ''}`;

// Dữ liệu bảng tin: tải trang đầu (limit bài), kéo để làm mới, tải thêm bài cũ hơn khi cuộn tới cuối
// enabled = false: no fetch yet (Home keeps one list for all its tabs and only loads posts once Community is opened)
export function useFeed(limit: number, enabled = true) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(true);
  const busy = useRef(false);
  const postsRef = useRef<Post[] | null>(null);
  postsRef.current = posts;

  const refresh = useCallback((pull = false) => {
    if (busy.current) return;
    busy.current = true;
    if (pull) setRefreshing(true);
    setError(null);
    fetchPosts(null, undefined, undefined, limit)
      .then((l) => {
        setPosts(rankPage(l));
        setMore(l.length >= limit);
      })
      .catch((e) => setError(String(e?.message ?? e)))
      .finally(() => {
        busy.current = false;
        setRefreshing(false);
      });
  }, [limit]);

  const loadMore = useCallback(() => {
    const cur = postsRef.current;
    if (busy.current || !more || !cur?.length) return;
    busy.current = true;
    // the list is ranked, so the oldest item is not necessarily the last one
    const oldest = cur.reduce((m, p) => Math.min(m, p.itemTime ?? p.createdAt), Number.MAX_SAFE_INTEGER);
    fetchPosts(null, oldest, undefined, limit)
      .then((l) => {
        setPosts((c) => {
          if (!c) return rankPage(l);
          const seen = new Set(c.map(feedKey));
          const fresh = l.filter((p) => {
            const k = feedKey(p);
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          });
          // only the newly fetched page is ranked: the list already on screen keeps its order
          return fresh.length ? [...c, ...rankPage(fresh)] : c;
        });
        setMore(l.length >= limit);
      })
      .catch(() => {})
      .finally(() => {
        busy.current = false;
      });
  }, [limit, more]);

  useEffect(() => {
    if (enabled && postsRef.current === null) refresh();
  }, [refresh, enabled]);
  useEffect(() => onPostPatch((p) => setPosts((l) => (l ? applyPatch(l, p) : l))), []);
  return { posts, error, refreshing, more, refresh, loadMore };
}
