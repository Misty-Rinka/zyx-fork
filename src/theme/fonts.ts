import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as Font from 'expo-font';
import { builtinFamily, DEFAULT_FONT, type FontChoice } from './fontChoice';
import { rebaseAppFile } from '../data/files';

// The face every Text / TextInput uses. `undefined` is the platform system font.
let family: string | undefined;
let choice: FontChoice = { ...DEFAULT_FONT };
let epoch = 0;
const listeners = new Set<() => void>();

const bump = () => {
  epoch += 1;
  listeners.forEach((f) => f());
};

export const DISPLAY_FONT = undefined;
export const CONDENSED_FONT = undefined;
export const HAND_FONT = undefined;

export const fontsLoaded = () => true;
export const fontEpoch = {
  get: () => epoch,
  bump,
  subscribe: (f: () => void) => {
    listeners.add(f);
    return () => listeners.delete(f);
  },
};

export const currentFontFamily = () => family;
export const currentFontChoice = () => choice;

function customFamilyName(uri: string) {
  let h = 0;
  for (let i = 0; i < uri.length; i++) h = (h * 31 + uri.charCodeAt(i)) | 0;
  return `ZyxUser${(h >>> 0).toString(16)}`;
}

async function loadCustom(uri: string): Promise<string | null> {
  const path = rebaseAppFile(uri);
  if (!path) return null;
  try {
    const name = customFamilyName(path);
    if (!Font.isLoaded(name)) await Font.loadAsync(name, path);
    return Font.isLoaded(name) ? name : null;
  } catch {
    return null;
  }
}

// Apply a saved choice. A custom file that fails to load falls back to the system font and reports false.
export async function applyFontChoice(next: FontChoice): Promise<boolean> {
  choice = next;
  if (next.kind === 'custom') {
    const loaded = await loadCustom(next.uri);
    family = loaded ?? undefined;
    bump();
    return !!loaded;
  }
  family = builtinFamily(next.kind, Platform.OS);
  bump();
  return true;
}

export function loadFonts() {
  // Custom files are applied once ThemeProvider has read the saved theme
}

export function useDisplayFont(): { fontFamily?: string; fontWeight?: 'normal' } {
  useSyncExternalStore(fontEpoch.subscribe, fontEpoch.get, fontEpoch.get);
  return family ? { fontFamily: family } : {};
}

export function useFontsReady() {
  return true;
}
