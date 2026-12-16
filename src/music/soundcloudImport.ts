// Import a SoundCloud playlist or album (16/12). Like the Spotify import, nothing is played from SoundCloud: the phone
// reads the public page of the playlist (soundcloud.com/<user>/sets/<name>) for its name, cover and songs, and every
// song is then looked up in ZYX's own catalogue (matchUpload below).
// The page carries the whole list of the playlist in its data block (window.__sc_hydration), but only the first few
// songs in full; the others are bare ids. Their titles are read the way the page itself reads them: its own track
// route (api-v2.soundcloud.com/tracks?ids=…), 50 ids a call, with the anonymous client id the same page carries.
// If SoundCloud refuses that, the import keeps the songs it has and says how many were left out.
import { log } from '../data/applog';
import type { Track } from '../data/mock';
import { toTrack, ytmusic } from './lazy';
import type { SpotifyList, SpotifyTrack } from './spotifyImport';
import type { Song } from './ytmusic';

// The desktop page: a phone User-Agent is sent to the mobile site, which is built differently
const DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PAGE = 50; // ids for each call of the track route

// soundcloud.com/<user>/sets/<name> (m. and www. too, a private link's /s-… kept), on.soundcloud.com/… short links
export function isSoundCloudLink(text: string): boolean {
  return /https?:\/\/(?:[a-z0-9-]+\.)?soundcloud\.com\/\S+/i.test(text) || /https?:\/\/soundcloud\.app\.goo\.gl\/\S+/i.test(text);
}
function pageUrl(text: string): string | null {
  const url = text.match(/https?:\/\/\S+/)?.[0]?.replace(/[)\]>.,]+$/, '');
  if (!url || !isSoundCloudLink(url)) return null;
  // the mobile site's address → the desktop one (same path)
  return url.replace(/^https?:\/\/(?:m|www)\.soundcloud\.com\//i, 'https://soundcloud.com/');
}

type ScUser = { username?: string };
type ScTrack = { id?: number; kind?: string; title?: string; duration?: number; full_duration?: number; artwork_url?: string | null; user?: ScUser; publisher_metadata?: { artist?: string } | null };
type ScPlaylist = { id?: number; kind?: string; title?: string; artwork_url?: string | null; is_album?: boolean; track_count?: number; tracks?: ScTrack[]; user?: ScUser };
export type ScPage = { playlist: ScPlaylist; clientId?: string };

// The page's data block: a list of { hydratable, data }. Its playlist entry is the playlist, apiClient the client id
export function parseSoundCloudPage(html: string): ScPage | null {
  const raw = html.match(/window\.__sc_hydration\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/)?.[1];
  if (!raw) return null;
  let blocks: { hydratable?: string; data?: unknown }[];
  try {
    blocks = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(blocks)) return null;
  const playlist = blocks.find((b) => b?.hydratable === 'playlist')?.data as ScPlaylist | undefined;
  if (!playlist || !Array.isArray(playlist.tracks)) return null;
  const client = blocks.find((b) => b?.hydratable === 'apiClient')?.data as { id?: unknown } | undefined;
  return { playlist, clientId: typeof client?.id === 'string' && /^[A-Za-z0-9]{16,64}$/.test(client.id) ? client.id : undefined };
}

// SoundCloud has one title line and the uploader's name, and the line follows no rule: "Artist - Title",
// "Title - Remixer Remix", a whole medley, a file name ending in .mp3. The uploader is often a channel, and the artist
// field of an upload can hold anything (16/12: one held another song's name). So the line is kept whole as the title
// and matched as a whole (matchUpload); the uploader is only a hint.
export function toWanted(t: ScTrack): SpotifyTrack | null {
  const title = (t.title ?? '').replace(/\.(mp3|wav|m4a|flac)\s*$/i, '').replace(/\s+/g, ' ').trim();
  if (!title) return null;
  const uploader = (t.user?.username ?? '').trim();
  const ms = t.full_duration ?? t.duration ?? 0;
  return { title, artists: uploader ? [uploader] : [], duration: Math.round(ms / 1000) };
}

// ---------------- Matching an upload ----------------
// A Spotify track has a clean title and artist, and is looked up among YouTube Music's songs. A SoundCloud upload is
// mostly a remix or a re-upload that lives on YouTube as a video with much the same title line. So: search with the
// whole line, among songs and music videos first, then on plain YouTube, and keep the result whose title shares the
// most words with it.
const plain = (x: string) =>
  x
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
// words that say nothing about which song it is
const FILLER = new Set(['official', 'mv', 'audio', 'video', 'lyrics', 'lyric', 'music', 'nhac', 'hot', 'trend', 'tiktok', 'tik', 'tok', 'full', 'hd', 'ft', 'feat', 'x', 'prod', 'free', 'download', 'dl', 'mp3', 'ver', 'version', 'the', 'a', 'va', 'vs']);
// words that say which cut of the song it is: both sides have to agree on them
const CUTS = ['remix', 'mashup', 'cover', 'live', 'acoustic', 'instrumental', 'karaoke', 'beat', 'lofi', 'slowed', 'sped', 'nightcore', 'nonstop', 'mixtape'];
function wordsOf(x: string): string[] {
  return plain(x)
    .split(' ')
    .filter((w) => w.length > 0 && !FILLER.has(w) && !/^(19|20)\d\d$/.test(w));
}
export const UPLOAD_MIN = 0.62;
export function scoreUpload(want: SpotifyTrack, got: Song): number {
  const w = wordsOf(want.title);
  const cuts = new Set(w.filter((x) => CUTS.includes(x)));
  const names = w.filter((x) => !CUTS.includes(x));
  const gTitle = wordsOf(got.title);
  const gAll = new Set([...gTitle, ...wordsOf(got.artist ?? '')]);
  if (!names.length || !gTitle.length) return 0;
  // how much of the upload's line the result carries (title or channel), and how much of the result's title is in the line
  const hit = names.filter((x) => gAll.has(x)).length;
  const carried = hit / names.length;
  const wantSet = new Set(w);
  const gNames = gTitle.filter((x) => !CUTS.includes(x));
  const back = gNames.length ? gNames.filter((x) => wantSet.has(x) || want.artists.some((a) => wordsOf(a).includes(x))).length / gNames.length : 0;
  // one shared word is not a match, unless the line has only that one
  if (hit < Math.min(2, names.length)) return 0;
  let s = carried * 0.6 + back * 0.25;
  // length: close is a good sign; several times longer or shorter is another thing (a one hour nonstop, a short clip)
  if (want.duration && got.duration) {
    const r = got.duration / want.duration;
    s += r > 0.93 && r < 1.07 ? 0.15 : r > 0.8 && r < 1.25 ? 0.1 : r > 0.5 && r < 2 ? 0.03 : -0.3;
  } else s += 0.05;
  // a remix is not the original, and the other way round
  const gCuts = new Set(gTitle.filter((x) => CUTS.includes(x)));
  for (const c of CUTS) {
    if (cuts.has(c) === gCuts.has(c)) continue;
    // the original in place of its remix (or a karaoke, a cover, a live take, an hour of nonstop) is the wrong song
    if (c === 'remix' || c === 'nonstop' || c === 'karaoke' || c === 'cover' || c === 'live') s = Math.min(s, 0.5) - 0.02;
    else s -= 0.08;
  }
  // most of the line's words have to be there: "Em Của Ngày Hôm Qua" is not "Em Của Quá Khứ". A long line (a medley,
  // a line with label and tags) may miss a few more
  if (carried < (names.length >= 8 ? 0.6 : 0.75)) s = Math.min(s, 0.5);
  return s;
}
function best(want: SpotifyTrack, songs: Song[]): { song: Song | null; score: number } {
  let song: Song | null = null;
  let score = -1;
  for (const g of songs.slice(0, 12)) {
    const sc = scoreUpload(want, g);
    if (sc > score) {
      song = g;
      score = sc;
    }
  }
  return { song, score };
}
export async function matchUpload(want: SpotifyTrack): Promise<Track | null> {
  // the search line: the upload's line without bracket noise like [FREE DOWNLOAD], cut to a length YouTube takes well
  const q = want.title
    .replace(/[\[(（【][^\])）】]*(free|download|buy|out now|click|link)[^\])）】]*[\])）】]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110);
  let top: { song: Song | null; score: number } = { song: null, score: -1 };
  try {
    // YouTube Music: songs, then its music videos (most remixes are there as videos)
    const r = await ytmusic().searchMusic(q, 'song');
    top = best(want, [...r.songs.slice(0, 6), ...r.videos.slice(0, 8)]);
  } catch (e) {
    if (!(e as { noResults?: boolean })?.noResults) log('error', `soundcloud import: search failed for "${q}": ${String(e)}`);
  }
  if (top.score < UPLOAD_MIN) {
    try {
      // plain YouTube: uploads that YouTube Music does not list
      const r = await ytmusic().searchMusic(q, 'youtube');
      const more = best(want, r.videos);
      if (more.score > top.score) top = more;
    } catch (e) {
      if (!(e as { noResults?: boolean })?.noResults) log('error', `soundcloud import: YouTube search failed for "${q}": ${String(e)}`);
    }
  }
  if (top.song && top.score >= UPLOAD_MIN) return toTrack(top.song);
  // what came closest goes to the log, so the bar and the word lists can be tuned on real cases
  log('music', `soundcloud import: no match for "${want.title}" (${want.duration}s) · closest ${top.song ? `"${top.song.title}" by ${top.song.artist} (${top.song.duration ?? '?'}s) ${top.score.toFixed(2)}` : 'nothing'}`);
  return null;
}

async function fetchTracks(ids: number[], clientId: string): Promise<{ got: Map<number, ScTrack>; refused?: number }> {
  const got = new Map<number, ScTrack>();
  for (let i = 0; i < ids.length; i += PAGE) {
    const part = ids.slice(i, i + PAGE);
    const res = await fetch(`https://api-v2.soundcloud.com/tracks?ids=${part.join(',')}&client_id=${clientId}`, { headers: { 'User-Agent': DESKTOP_UA, Accept: 'application/json', Origin: 'https://soundcloud.com', Referer: 'https://soundcloud.com/' } });
    if (!res.ok) {
      log('music', `soundcloud import: track route refused (${res.status}) after ${got.size}/${ids.length}`);
      return { got, refused: res.status };
    }
    const rows = (await res.json()) as ScTrack[];
    if (Array.isArray(rows)) for (const r of rows) if (typeof r?.id === 'number') got.set(r.id, r);
  }
  return { got };
}

export async function fetchSoundCloudList(text: string): Promise<SpotifyList | null> {
  const url = pageUrl(text.trim());
  if (!url) return null;
  const t0 = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': DESKTOP_UA, 'Accept-Language': 'en' } });
  if (!res.ok) {
    log('error', `soundcloud import: page ${res.status}`);
    return null;
  }
  const html = await res.text();
  const page = parseSoundCloudPage(html);
  if (!page) {
    // a song, a profile or a page in a shape we don't know: say what it was, so a new shape can be read next time
    const kinds = [...html.matchAll(/"hydratable":"([a-zA-Z]+)"/g)].map((m) => m[1]);
    log('music', `soundcloud import: no playlist on ${res.url} (${html.length} bytes) · blocks: ${[...new Set(kinds)].join(', ') || 'none'}`);
    return null;
  }
  const { playlist, clientId } = page;
  const rows = playlist.tracks ?? [];
  const bare = rows.filter((t) => !t.title && typeof t.id === 'number').map((t) => t.id as number);
  log('music', `soundcloud import: "${playlist.title}" lists ${rows.length}, ${rows.length - bare.length} in full, client id ${clientId ? 'yes' : 'no'}`);
  let more = new Map<number, ScTrack>();
  if (bare.length && clientId) {
    try {
      more = (await fetchTracks(bare, clientId)).got;
    } catch (e) {
      log('error', `soundcloud import: reading the other songs failed: ${String(e)}`);
    }
  }
  // the playlist's own order; a song SoundCloud did not give (private, removed, or refused) is left out
  const tracks: SpotifyTrack[] = [];
  let cover = playlist.artwork_url ?? undefined;
  for (const row of rows) {
    const t = row.title ? row : typeof row.id === 'number' ? more.get(row.id) : undefined;
    if (!t) continue;
    cover = cover ?? t.artwork_url ?? undefined;
    const want = toWanted(t);
    if (want) tracks.push(want);
  }
  const list: SpotifyList = {
    from: 'soundcloud',
    kind: playlist.is_album ? 'album' : 'playlist',
    id: String(playlist.id ?? ''),
    name: (playlist.title ?? '').trim() || 'SoundCloud',
    cover: cover?.replace(/-large\.(jpg|png)$/, '-t500x500.$1'),
    tracks,
    total: Math.max(playlist.track_count ?? 0, rows.length, tracks.length),
  };
  log('music', `soundcloud import: "${list.name}" ${tracks.length}/${list.total} songs in ${Date.now() - t0}ms`);
  return list;
}
