// Kept so older call sites still compile. The Dot theme is gone, so this mark never draws.
import type { ViewStyle } from 'react-native';

export const DOT_RED = () => '#D42E24';

export function DotMark(_props: { on: boolean; size?: number; style?: ViewStyle }) {
  return null;
}
