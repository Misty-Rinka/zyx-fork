// Shared deep-link scheme pattern for this fork and the original ZYX app.
// Kept out of shareLink.ts so community.ts can parse profile links without a circular import.
export const LINK_SCHEME = '(?:zyxfork(?:-beta|-lab)?|zyx(?:-beta|-lab)?)';

export function profileIdFromLink(url: string): string | null {
  const m = url.trim().match(new RegExp(`^${LINK_SCHEME}:\\/\\/u\\/([0-9a-f-]{36})`, 'i'));
  return m ? m[1] : null;
}
