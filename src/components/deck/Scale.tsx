// A scale under a needle that stands still in the middle (23/12, Tyson): the scale is pulled left or right and stops on
// a mark. Used for Crossfade (0 to 6 s) and Sleep (0 to 600 min) in the Audio mode sheet.
// The scale moves on the UI thread. It is drawn in pieces and only the ones near the needle exist: ten hours of minutes
// in one drawing would be wider than a phone can hold.
import React, { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '../T';
import { hapticTick } from '../haptics';
import { EASE_OUT as EASE } from '../../theme/motion';
import type { DeckLook } from './look';

export type ScaleSpec = {
  max: number;
  step: number; // where it can stop
  unit: number; // points per 1
  tick: number; // a mark every
  mid: number; // a longer mark every
  big: number; // the longest, with a number, every. A piece is one of these
  zero: string; // the word at 0
  glide: number; // how far a flick carries on, in seconds of its speed
};

const Piece = memo(function Piece({ spec, i, look, picked }: { spec: ScaleSpec; i: number; look: DeckLook; picked: boolean }) {
  const from = i * spec.big;
  const n = Math.round(spec.big / spec.tick);
  const [small, big] = useMemo(() => {
    let a = '';
    let b = '';
    for (let k = 0; k < n; k++) {
      const v = from + k * spec.tick;
      if (v > spec.max + 1e-6) break;
      const x = (k * spec.tick * spec.unit + 1).toFixed(1);
      if (!k) b += `M${x} 0V16`;
      else a += `M${x} 0V${Math.abs(v / spec.mid - Math.round(v / spec.mid)) < 1e-6 ? 12 : 8}`;
    }
    return [a, b];
  }, [from, n, spec]);
  const w = spec.big * spec.unit;
  return (
    <View style={{ position: 'absolute', left: from * spec.unit - 1, top: 0, width: w, height: 60 }}>
      <Svg width={w} height={16}>
        {small ? <Path d={small} stroke={look.tick} strokeWidth={1.5} /> : null}
        <Path d={big} stroke={look.tickBig} strokeWidth={1.5} />
      </Svg>
      <Text numberOfLines={1} style={{ position: 'absolute', left: -29, top: 27, width: 60, textAlign: 'center', color: picked ? look.on : look.soft, fontSize: 13, fontWeight: look.bold, fontVariant: ['tabular-nums'] }}>{from ? String(from) : spec.zero}</Text>
    </View>
  );
});

// pos: the place of the scale (in its own unit), shared with the page above it. onLive: the mark under the needle while
// it is pulled, null when it is let go. onPick: where it stopped
export function Scale({ look, w, spec, value, pos, label, text, faded, onLive, onPick }: {
  look: DeckLook; w: number; spec: ScaleSpec; value: number; pos: SharedValue<number>; label: string; text: string; faded?: boolean; onLive: (v: number | null) => void; onPick: (v: number) => void;
}) {
  const reduced = useReducedMotion();
  const { max, step, unit, big, glide } = spec;
  const from = useSharedValue(0);
  const held = useSharedValue(false);
  const [near, setNear] = useState(() => Math.round(value / big));
  useEffect(() => {
    if (!held.value) pos.value = withTiming(value, { duration: reduced ? 0 : 240, easing: EASE });
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = (v: number) => {
    hapticTick();
    onLive(v);
  };
  const drop = (v: number) => {
    onPick(v);
    onLive(null);
  };
  useAnimatedReaction(
    () => Math.round(Math.max(0, Math.min(max, pos.value)) / step) * step,
    (v, was) => {
      if (was !== null && v !== was && held.value) scheduleOnRN(live, v);
    }
  );
  useAnimatedReaction(
    () => Math.round(pos.value / big),
    (v, was) => {
      if (v !== was) scheduleOnRN(setNear, v);
    }
  );
  const pan = usePanGesture({
    activeOffsetX: [-4, 4],
    failOffsetY: [-14, 14],
    onActivate: (e) => {
      'worklet';
      cancelAnimation(pos);
      held.value = true;
      from.value = pos.value + e.translationX / unit;
    },
    onUpdate: (e) => {
      'worklet';
      const v = from.value - e.translationX / unit;
      pos.value = v < 0 ? v * 0.3 : v > max ? max + (v - max) * 0.3 : v; // past the ends: resists
    },
    onDeactivate: (e) => {
      'worklet';
      const to = Math.round(Math.max(0, Math.min(max, pos.value - (e.velocityX * glide) / unit)) / step) * step;
      pos.value = withTiming(to, { duration: Math.min(700, 180 + Math.abs(to - pos.value) * unit), easing: EASE }, (done) => {
        if (!done) return;
        held.value = false;
        scheduleOnRN(drop, to);
      });
    },
  });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: w / 2 - pos.value * unit }] }));
  const span = Math.ceil(w / 2 / (big * unit)) + 1;
  const last = Math.floor(max / big);
  const pieces: number[] = [];
  for (let i = Math.max(0, near - span); i <= Math.min(last, near + span); i++) pieces.push(i);
  const nudge = (d: number) => onPick(Math.max(0, Math.min(max, value + d)));
  const end = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}00` : 'transparent');
  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => nudge((e.nativeEvent.actionName === 'increment' ? 1 : -1) * Math.max(step, spec.mid))}
        style={{ width: w, height: 70, overflow: 'hidden' }}
      >
        <Animated.View style={[{ position: 'absolute', left: 0, top: 10, height: 60, width: 1, opacity: faded ? 0.38 : 1 }, slide]}>
          {pieces.map((i) => <Piece key={i} spec={spec} i={i} look={look} picked={!faded && Math.abs(value - i * big) < 1e-6} />)}
        </Animated.View>
        <LinearGradient pointerEvents="none" colors={[look.screenBg, end(look.screenBg)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, { left: 0 }]} />
        <LinearGradient pointerEvents="none" colors={[end(look.screenBg), look.screenBg]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.side, { right: 0 }]} />
        <View pointerEvents="none" style={{ position: 'absolute', left: w / 2 - 1.5, top: 0, width: 3, height: 30, borderRadius: 2, backgroundColor: look.needle }} />
      </View>
    </GestureDetector>
  );
}
const styles = StyleSheet.create({ side: { position: 'absolute', top: 0, bottom: 0, width: 48 } });
