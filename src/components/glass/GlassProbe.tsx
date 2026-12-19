// TEMPORARY (19/12): numbered test chips to find where Apple's glass stops being drawn in Library (Glass for all, iOS).
// Each chip is one Apple glass view (regular, tinted red so it cannot be missed on a black page) with its number on it.
// A chip that shows only its number has no glass: the place it sits in is where iOS refuses to draw. Remove when found.
import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { log } from '../../data/applog';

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
  // odd numbers get their effect late (0.7 s after mount, when the tab is opaque): the fix being tested. Even numbers keep
  // the effect from the first frame, as before: they show what an early effect does
  const late = n % 2 === 1;
  const [armed, setArmed] = useState(!late);
  useEffect(() => {
    if (!late) return;
    const id = setTimeout(() => setArmed(true), 700);
    return () => clearTimeout(id);
  }, [late]);
  if (!AG) return null;
  return (
    <View pointerEvents="none" style={{ width: 56, height: 34, alignItems: 'center', justifyContent: 'center' }}>
      <AG.GlassView
        glassEffectStyle={armed ? "regular" : "none"}
        tintColor="#D7301F"
        colorScheme="dark"
        onLayout={(e) => log('ui', `glass probe ${n} (${where}): laid out ${Math.round(e.nativeEvent.layout.width)}x${Math.round(e.nativeEvent.layout.height)} · src/components/glass/GlassProbe.tsx`)}
        style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 17 }}
      />
      <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>{n}</Text>
    </View>
  );
}
