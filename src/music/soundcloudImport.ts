// Import a SoundCloud playlist or album (16/12). Like the Spotify import, nothing is played from SoundCloud: the phone
// reads the public page of the playlist (soundcloud.com/<user>/sets/<name>) for its name, cover and songs, and every
// song is then looked up by title + artist in ZYX's own catalogue (matchAll in spotifyImport.ts).
// The page carries the whole list of the playlist in its data block (window.__sc_hydration), but only the first few
// songs in full; the others are bare ids. Their titles are read the way the page itself reads them: its own track
// route (api-v2.soundcloud.com/tracks?ids=…), 50 ids a call, with the anonymous client id the same page carries.
// If SoundCloud refuses that, the import keeps the songs it has and says how many were left out.
import { log } from '../data/applog';
import type { SpotifyList, SpotifyTrack } from './spotifyImport';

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

// SoundCloud has one title line and the uploader's name. Uploads are very often named "Artist - Title", and the
// uploader is then a label, a channel or a DJ: take the artist from the title and keep the uploader as a second
// guess. A name the rights holder filed (publisher_metadata.artist) is trusted first.
export function toWanted(t: ScTrack): SpotifyTrack | null {
  const full = (t.title ?? '').trim();
  if (!full) return null;
  const uploader = (t.user?.username ?? '').trim();
  const filed = (t.publisher_metadata?.artist ?? '').trim();
  let title = full;
  const artists: string[] = [];
  const dash = full.match(/^(.{1,80}?)\s+[-–—]\s+(.+)$/);
  if (dash) {
    artists.push(dash[1].trim());
    title = dash[2].trim();
  }
  if (filed && !artists.some((a) => a.toLowerCase() === filed.toLowerCase())) artists.unshift(filed);
  if (uploader && !artists.some((a) => a.toLowerCase() === uploader.toLowerCase())) artists.push(uploader);
  const ms = t.full_duration ?? t.duration ?? 0;
  return { title, artists, duration: Math.round(ms / 1000) };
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
