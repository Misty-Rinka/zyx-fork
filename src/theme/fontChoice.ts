// Font choices the user can pick in Settings → Custom font. Pure helpers so sanitize / tests stay free of native modules.

export type FontKind = 'system' | 'sans' | 'serif' | 'mono' | 'rounded' | 'custom';

export interface FontChoice {
  kind: FontKind;
  uri: string; // custom file copied into the app; empty for the built-in faces
  name: string; // original file name, shown in Settings
}

export const DEFAULT_FONT: FontChoice = { kind: 'system', uri: '', name: '' };

export const FONT_KINDS: readonly FontKind[] = ['system', 'sans', 'serif', 'mono', 'rounded', 'custom'];

export const isFontKind = (v: unknown): v is FontKind => typeof v === 'string' && (FONT_KINDS as readonly string[]).includes(v);

export function isFontFileName(name: string): boolean {
  return /\.(ttf|otf)$/i.test(name.split('?')[0] ?? '');
}

// Built-in faces. `undefined` means the platform system font (the app's current default).
export function builtinFamily(kind: FontKind, os: string): string | undefined {
  if (kind === 'sans') return os === 'ios' ? 'System' : 'sans-serif';
  if (kind === 'serif') return os === 'ios' ? 'Georgia' : 'serif';
  if (kind === 'mono') return os === 'ios' ? 'Menlo' : 'monospace';
  // iOS ships ui-rounded; Android has no matching system face, so rounded falls back to sans-serif there
  if (kind === 'rounded') return os === 'ios' ? 'ui-rounded' : os === 'android' ? 'sans-serif' : 'sans-serif';
  return undefined;
}

export function sanitizeFont(raw: unknown, rebase: (uri: string) => string = (u) => u): FontChoice {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_FONT };
  const src = raw as Record<string, unknown>;
  const kind = isFontKind(src.kind) ? src.kind : 'system';
  const uri = typeof src.uri === 'string' ? rebase(src.uri) : '';
  const name = typeof src.name === 'string' ? src.name : '';
  if (kind === 'custom') {
    if (!uri || (name && !isFontFileName(name)) || (!name && !isFontFileName(uri))) return { ...DEFAULT_FONT };
    return { kind: 'custom', uri, name: name || uri.split('/').pop() || 'font.ttf' };
  }
  return { kind, uri: '', name: '' };
}

// Saved / synced "dot" is no longer a style: land on the current default (Haze)
export function migrateRemovedStyle(style: unknown): string | undefined {
  if (style === 'dot') return 'haze';
  return typeof style === 'string' ? style : undefined;
}

// Cloud backups cannot carry a custom font file. An upstream save has no `font` at all, and another
// phone's file:// URI will not load here. Keep this phone's choice unless the backup names a built-in face.
export function fontAfterCloudRestore(local: FontChoice, cloud: unknown): FontChoice {
  if (!cloud || typeof cloud !== 'object' || Array.isArray(cloud) || !('kind' in cloud)) return sanitizeFont(local);
  const restored = sanitizeFont(cloud);
  if (restored.kind === 'custom') return sanitizeFont(local);
  return restored;
}
