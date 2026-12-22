// The playlist card of the Cartoon style (Home's shortcuts and the Library grid): the cover, the name and one line
// under it, on a card in the cover's own colour with a thick bottom edge and snow on top
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../T';
import { useToonFace, type ToonFace } from '../../theme/toonCover';
import { skinMode, toonEdge } from '../../theme/skin';
import { SnowLayer } from './ToonSnow';

export const TOON_GAP = 28; // between two rows of cards: 6 for the edge, 9 for the snow, and air
export function ToonTile({ thumb, liked, face: own, title, sub, cover }: { thumb?: string; liked?: boolean; face?: ToonFace; title: string; sub?: string; cover: React.ReactNode }) {
  const read = useToonFace(own ? undefined : thumb, liked);
  const c = own ?? read;
  if (!c) return null;
  return (
    <>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 18, borderCurve: 'circular', backgroundColor: c.face, boxShadow: `0px 5px 0px ${c.edge}` }]} />
      {/* the cover a little smaller than in the other styles: the two columns stand further apart here */}
      <View style={{ width: 44, height: 50, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ transform: [{ scale: 0.9 }] }}>{cover}</View>
      </View>
      <View style={{ flex: 1, marginLeft: 9, marginRight: 6, paddingTop: 5 }}>
        <Text numberOfLines={1} style={{ color: c.ink, fontSize: 14, fontWeight: '800' }}>{title}</Text>
        {!!sub && <Text numberOfLines={1} style={{ color: c.soft, fontSize: 11.5, fontWeight: '500', marginTop: 1 }}>{sub}</Text>}
      </View>
      <SnowLayer depth={0.8} />
    </>
  );
}

// The chunky block everything in Cartoon is made of, as a layer inside any pressable: a flat face, its thick lower
// edge, and the snow (snow = 0: none). Without a colour it is the plain card of the page
export function ToonFill({ color, radius = 20, snow = 0.75, edge = 6 }: { color?: string; radius?: number; snow?: number; edge?: number }) {
  const l = skinMode.look;
  return (
    <>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderCurve: 'circular', backgroundColor: color ?? l.up, boxShadow: color ? `0px ${edge}px 0px ${toonEdge(color)}` : l.upShadow?.replace('0px 6px', `0px ${edge}px`) }]} />
      {snow > 0 ? <SnowLayer depth={snow} /> : null}
    </>
  );
}
// a small coloured square behind an icon
export function ToonBadge({ color, size = 34, children }: { color: string; size?: number; children: React.ReactNode }) {
  return <View style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: color, boxShadow: '0px 3px 0px rgba(0,0,0,0.15)', alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
}
