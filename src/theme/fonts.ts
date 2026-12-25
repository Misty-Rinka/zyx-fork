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

const PRESET_ASSETS: Record<string, number> = {
  HarmonyOSSans: require('../../assets/fonts/HarmonyOS_SansSC_Regular.ttf'),
  ZyxSerif: require('../../assets/fonts/NotoSerif-Regular.ttf'),
  ZyxPapyrus: require('../../assets/fonts/UncialAntiqua-Regular.ttf'),
};

// Load only the face the user picked. HarmonyOS Sans SC is ~8.5 MB, so the other presets stay unloaded
// until they are chosen or previewed.
// Android 12+ (this app's minSdk): expo-font registers the face with ReactFontManager.addCustomFont.
// Text that also sets fontWeight 600/700 then calls Typeface.create(customFace, weight), which
// synthesizes bold on that face. It does not fall back to the system font. A real Bold file for
// HarmonyOS Sans SC would add about 8 MB, so the bundled presets stay Regular only.
export async function loadPresetFace(name: string): Promise<boolean> {
  if (Font.isLoaded(name)) return true;
  const asset = PRESET_ASSETS[name];
  if (!asset) return false;
  try {
    await Font.loadAsync(name, asset);
    return Font.isLoaded(name);
  } catch {
    return false;
  }
}

async function faceReady(name: string | undefined): Promise<boolean> {
  if (!name) return true;
  if (name === 'Papyrus' && Platform.OS === 'ios') return true;
  return loadPresetFace(name);
}

// Apply a saved choice. A custom file that fails to load falls back to the system font and reports 'failed'.
// Each call takes a sequence number: switching font quickly starts overlapping loads, and only the newest call
// may set the face (a slower earlier load finishing late must not overwrite the newer choice: it reports 'stale').
export type FontApplyResult = 'applied' | 'failed' | 'stale';
let seq = 0;
export async function applyFontChoice(next: FontChoice): Promise<FontApplyResult> {
  const mine = ++seq;
  if (next.kind === 'custom') {
    const loaded = await loadCustom(next.uri);
    if (mine !== seq) return 'stale'; // a newer choice took over meanwhile
    choice = loaded ? next : { ...DEFAULT_FONT }; // a custom file that failed to load must not stay as the current choice
    family = loaded ?? undefined;
    bump();
    return loaded ? 'applied' : 'failed';
  }
  const face = builtinFamily(next.kind, Platform.OS);
  const ok = await faceReady(face);
  if (mine !== seq) return 'stale';
  if (face && !ok) {
    family = undefined;
    choice = { ...DEFAULT_FONT };
    bump();
    return 'failed';
  }
  choice = next;
  family = face;
  bump();
  return 'applied';
}

export function loadFonts() {
  // Preset files load when a choice is applied, not at startup
}

export function useDisplayFont(): { fontFamily?: string; fontWeight?: 'normal' } {
  useSyncExternalStore(fontEpoch.subscribe, fontEpoch.get, fontEpoch.get);
  return family ? { fontFamily: family } : {};
}

export function useFontsReady() {
  return true;
}
