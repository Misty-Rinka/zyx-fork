import { useTheme } from './ThemeProvider';

// The app draws every language in the platform system font. These names stay exported so older call sites keep compiling.
export const DISPLAY_FONT = undefined;
export const CONDENSED_FONT = undefined;
export const HAND_FONT = undefined;

export const fontsLoaded = () => true;
export const fontEpoch = {
  get: () => 0,
  bump: () => {},
  subscribe: (_f: () => void) => () => {},
};

export function loadFonts() {}

const NO_FONT = {};
export function useDisplayFont(): { fontFamily?: string; fontWeight?: 'normal' } {
  useTheme();
  return NO_FONT;
}

export function useFontsReady() {
  return true;
}
