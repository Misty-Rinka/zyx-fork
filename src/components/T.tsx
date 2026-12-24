// The app's Text and TextInput. Every screen imports them from here instead of react-native.
// The whole app uses the platform system font, so every language (including CJK and Thai) draws with the phone's own face.
import React from 'react';
import { Animated as RNAnimated, Text as RNText, TextInput as RNTextInput } from 'react-native';
import Animated from 'react-native-reanimated';

export function Text(props: React.ComponentProps<typeof RNText>) {
  return <RNText {...props} />;
}
// so `useRef<Text>` and `typeof Text` in the screens keep meaning the native text
export type Text = React.ComponentRef<typeof RNText>;

export function TextInput(props: React.ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...props} />;
}
export type TextInput = React.ComponentRef<typeof RNTextInput>;

// Animated text (entering animations, animated styles)
export const AText = Animated.createAnimatedComponent(Text);
// the same for React Native's own Animated (lyrics)
export const KText = RNAnimated.createAnimatedComponent(Text);
