// Playlist share links (feedback from snow_cloud, 05/12). This fork uses zyxfork:// so links do not open the
// original ZYX app. Pasted in Safari / Notes they open Zyx Fork on the right page. Chat apps (Discord, Messenger)
// don't make custom schemes tappable; an https redirect page can come later.
//   zyxfork://s/<id>              someone's public playlist on the ZYX server (shared_playlists.id)
//   zyxfork://yt/playlist/<id>    a YouTube Music playlist
//   zyxfork://yt/album/<id>       a YouTube Music album
//   zyxfork://u/<id>              a user's profile (profile card Share button and the profile QR code, 07/12)
// Incoming zyx:// links from the original app are still parsed so a pasted original link can be imported here.
import type { Page } from '../nav/Nav';
import { currentAccount } from './auth';
import { findSharedPlaylist } from './community';
import { getPlaylist, setPlaylistPublic } from './db';
import { syncSharedPlaylists } from './sharedSync';

const FALLBACK_SCHEME = 'zyxfork';
const LINK_SCHEME = '(?:zyxfork(?:-beta|-lab)?|zyx(?:-beta|-lab)?)';

export function appScheme(): string {
  try {
    const C = (require('expo-constants') as typeof import('expo-constants')).default;
    const s = C.expoConfig?.scheme;
    const scheme = Array.isArray(s) ? s[0] : s;
    if (typeof scheme === 'string' && scheme) return scheme;
  } catch {}
  return FALLBACK_SCHEME;
}

export const sharedLink = (serverId: string) => `${appScheme()}://s/${serverId}`;
export const ytLink = (kind: 'playlist' | 'album', id: string) => `${appScheme()}://yt/${kind}/${id}`;
export const userLink = (userId: string) => `${appScheme()}://u/${userId}`;

export function profileIdFromLink(url: string): string | null {
  const m = url.trim().match(new RegExp(`^${LINK_SCHEME}:\\/\\/u\\/([0-9a-f-]{36})`, 'i'));
  return m ? m[1] : null;
}

// A local playlist of mine: make it public if needed, push it to the server, then return its link.
// null + reason when it can't be shared (not signed in, upload failed)
export async function linkForMyPlaylist(localId: string): Promise<{ url: string; madePublic: boolean } | { error: 'signin' | 'failed' }> {
  const uid = currentAccount()?.id;
  if (!uid) return { error: 'signin' };
  const p = getPlaylist(localId);
  if (!p) return { error: 'failed' };
  const madePublic = !p.isPublic;
  if (madePublic) setPlaylistPublic(localId, true);
  try {
    await syncSharedPlaylists();
    const id = await findSharedPlaylist(uid, localId);
    return id ? { url: sharedLink(id), madePublic } : { error: 'failed' };
  } catch {
    return { error: 'failed' };
  }
}

// zyxfork://… (or a pasted original zyx://…) → the page to open, or null when it isn't one of ours
export function pageForLink(url: string): Page | null {
  const m = url.match(new RegExp(`^${LINK_SCHEME}:\\/\\/([^?#]*)`, 'i'));
  if (!m) return null;
  const parts = m[1].split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'u' && parts[1] && /^[0-9a-f-]{36}$/i.test(parts[1])) return { type: 'user', id: parts[1] };
  if (parts[0] === 's' && parts[1]) return { type: 'collection', source: 'shared', kind: 'playlist', id: parts[1], title: '' };
  if (parts[0] === 'yt' && (parts[1] === 'playlist' || parts[1] === 'album') && parts[2])
    return { type: 'collection', source: 'yt', kind: parts[1], id: parts[2], title: '' };
  return null;
}

// A ZYX playlist or album link anywhere in a pasted text (the Share message is the title, then the link), for Import.
// Profile links have no songs: null
export type ZyxList = { source: 'shared'; id: string } | { source: 'yt'; kind: 'playlist' | 'album'; id: string };
export function zyxListIn(text: string): ZyxList | null {
  for (const m of text.matchAll(new RegExp(`${LINK_SCHEME}:\\/\\/[^\\s"'<>]+`, 'gi'))) {
    let page: Page | null = null;
    try {
      page = pageForLink(m[0].replace(/[.,;:!)\]]+$/, ''));
    } catch {} // a broken %-code in the link
    if (page?.type !== 'collection') continue;
    if (page.source === 'shared' && /^[0-9a-f-]{36}$/i.test(page.id)) return { source: 'shared', id: page.id };
    if (page.source === 'yt' && (page.kind === 'playlist' || page.kind === 'album')) return { source: 'yt', kind: page.kind, id: page.id };
  }
  return null;
}
