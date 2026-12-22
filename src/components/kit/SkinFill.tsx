// The fill of the two flat styles, Dot and Material (src/theme/skin.ts): one solid colour and, for Dot, a static
// shadow that makes the surface look raised or pressed in. No blur and nothing read from behind, so it costs the
// same whether the page is still or scrolling.
//   up     cards, buttons, rows            dn   fields, switch tracks, wells
//   float  dock and mini player            dark on a photo (back button on a cover)
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { skinMode } from '../../theme/skin';
import { SnowCap } from './ToonSnow';

export type SkinKind = 'up' | 'dn' | 'float';
// panelDark: a whole sheet that is dark in every theme — a solid dark surface
export function SkinFill({ radius, kind = 'up', dark, panelDark }: { radius: number; kind?: SkinKind; dark?: boolean; panelDark?: boolean }) {
  const l = skinMode.look;
  const backgroundColor = panelDark ? l.panelDark : dark ? l.onImage : kind === 'dn' ? l.dn : kind === 'float' ? l.float : l.up;
  const boxShadow = dark || panelDark ? undefined : kind === 'dn' ? l.dnShadow : kind === 'float' ? l.floatShadow : l.upShadow;
  // Material: a small round surface is an icon button, and those are tonal (the secondary container), where cards and
  // rows keep the plain container colour. The fill cannot know what it is used for, so it looks at its own size once
  const [round, setRound] = useState(false);
  const watch = skinMode.id === 'material' && kind === 'up' && !dark && !panelDark && radius >= 14 && radius <= 32;
  // Cartoon: a raised card (not a small button, not a field) gets a cap of snow along its top edge. It is drawn here,
  // under the card's content; the dock, mini player and pill switches lay theirs on top themselves (SnowLayer)
  const toon = skinMode.id === 'cartoon' && kind === 'up' && !dark && !panelDark;
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    <View
      pointerEvents="none"
      onLayout={
        watch || toon
          ? (e) => {
              const { width, height } = e.nativeEvent.layout;
              if (toon) {
                if (!size || Math.abs(size.w - width) > 1 || Math.abs(size.h - height) > 1) setSize({ w: width, h: height });
                return;
              }
              const is = Math.abs(width - height) < 2 && Math.abs(height - radius * 2) < 3;
              if (is !== round) setRound(is);
            }
          : undefined
      }
      style={[StyleSheet.absoluteFill, { borderRadius: radius, borderCurve: 'circular', backgroundColor: round && watch ? l.tonal : backgroundColor, boxShadow }]}
    >
      {toon && size && size.w >= 70 && size.h >= 56 ? <SnowCap width={size.w} depth={size.h > 160 ? 1.2 : 1} /> : null}
    </View>
  );
}
