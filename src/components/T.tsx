// The app's Text and TextInput. Every screen imports them from here instead of react-native.
// The face comes from Settings → Custom font; a missing or failed custom file falls back to the system font.
import React, { useSyncExternalStore } from 'react';
import { Animated as RNAnimated, Text as RNText, TextInput as RNTextInput } from 'react-native';
import Animated from 'react-native-reanimated';
import { currentFontFamily, fontEpoch } from '../theme/fonts';

function useFace(): string | undefined {
  useSyncExternalStore(fontEpoch.subscribe, fontEpoch.get, fontEpoch.get);
  return currentFontFamily();
}

function withFace<T extends { style?: unknown }>(props: T, face: string | undefined): T {
  if (!face) return props;
  // Caller's own fontFamily, if any, stays last so it still wins
  return { ...props, style: [{ fontFamily: face }, props.style] };
}

export function Text(props: React.ComponentProps<typeof RNText>) {
  const face = useFace();
  return <RNText {...withFace(props, face)} />;
}
// so `useRef<Text>` and `typeof Text` in the screens keep meaning the native text
export type Text = React.ComponentRef<typeof RNText>;

export function TextInput(props: React.ComponentProps<typeof RNTextInput>) {
  const face = useFace();
  return <RNTextInput {...withFace(props, face)} />;
}
export type TextInput = React.ComponentRef<typeof RNTextInput>;

// Animated text (entering animations, animated styles)
export const AText = Animated.createAnimatedComponent(Text);
// the same for React Native's own Animated (lyrics)
export const KText = RNAnimated.createAnimatedComponent(Text);
