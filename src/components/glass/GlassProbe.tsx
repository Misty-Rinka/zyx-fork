// TEMPORARY (19/12): numbered test chips for Apple's glass inside the tabs (Glass for all, iOS).
// Each chip is one Apple glass view (regular, tinted red so it cannot be missed on a black page) with its number on it,
// and it gets its effect exactly as every other glass in a tab does (useGlassArmed in Glass.tsx). Chip 6 sits in Home,
// where glass is known to draw: it must be red, or the chip itself is wrong. Chip 1 sits in Library at tab level (red since
// 19:27). Chips 2, 3, 4, 5, 9 sit one layer deeper each inside Library's scroll list (see LibraryScreen): the first one
// that is not red names the layer that stops the glass. Remove when done.
import React, { useContext, useEffect } from 'react';
import { Platform, Text, View } from 'react-native';
import { log } from '../../data/applog';
import { useGlassArmed } from '../Glass';
import { useLiquidEpochIf } from './liquidEpoch';
import { TabFadeCtx } from '../tabFade';

const AG: typeof import('expo-glass-effect') | null = (() => {
  if (Platform.OS !== 'ios') return null;
  try {
    const m = require('expo-glass-effect') as typeof import('expo-glass-effect');
    return m.isLiquidGlassAvailable() && m.isGlassEffectAPIAvailable() ? m : null;
  } catch {
    return null;
  }
})();
export const probeOn = !!AG;

export function GlassProbe({ n, where }: { n: number; where: string }) {
  const epoch = useLiquidEpochIf(true);
  const armed = useGlassArmed(epoch, false);
  const fade = useContext(TabFadeCtx);
  useEffect(() => {
    log('ui', `glass probe ${n} (${where}): effect ${armed ? 'on' : 'off'} · tab opacity ${fade ? fade.get().toFixed(2) : 'none'} · signal ${epoch} · src/components/glass/GlassProbe.tsx`);
  }, [armed]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!AG) return null;
  return (
    <View pointerEvents="none" style={{ width: 56, height: 34, alignItems: 'center', justifyContent: 'center' }}>
      <AG.GlassView
        glassEffectStyle={armed ? 'regular' : 'none'}
        tintColor="#D7301F"
        colorScheme="dark"
        style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 17 }}
      />
      <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>{n}</Text>
    </View>
  );
}
