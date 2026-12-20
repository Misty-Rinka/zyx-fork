// Concert hall controls (20/12, Tyson's approved mock): shown inside the Audio mode sheet while Concert hall is on.
// One curve through three points, as the equalizer's Simple look: Music, Voice, Reverb. Drag a point up or down.
// The sound itself is fxEngine's (mode 'hall'); this file only draws and reports.
// Motion: none of its own. A point follows the finger 1:1 in steps of 5 %, with a light tick every 10 %.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import { Text } from './T';
import { useT } from '../i18n';
import { HALL_KEYS, setHallLevel, useHall, type HallKey } from '../player/fxEngine';

const tick = () => {
  Haptics.selectionAsync().catch(() => {});
};
const H = 150; // the draggable height
const PAD = 15; // room above the top and below the bottom

// dark / accent / onAccent / ink: as in EqualizerPanel
export function HallPanel({ text, soft, accent, onAccent, dark = true, ink }: { text: string; soft: string; accent: string; onAccent: string; dark?: boolean; ink?: string }) {
  const n = (a: number) => (dark ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`);
  const t = useT();
  const hall = useHall();
  const [w, setW] = useState(0);
  const col = w > 0 ? w / HALL_KEYS.length : 0;
  const yOf = (v: number) => PAD + (1 - v) * (H - 2 * PAD);
  const pts = HALL_KEYS.map((k, i) => [col * (i + 0.5), yOf(hall[k])] as const);
  let line = '';
  let area = '';
  if (col > 0) {
    line = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      line += ` C${x0 + col / 2} ${y0} ${x1 - col / 2} ${y1} ${x1} ${y1}`;
    }
    area = `${line} L${pts[pts.length - 1][0]} ${H} L${pts[0][0]} ${H} Z`;
  }
  return (
    <View style={{ paddingBottom: 16 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={{ height: H }}>
        {w > 0 && (
          <Svg width={w} height={H} style={StyleSheet.absoluteFill}>
            <Line x1={0} x2={w} y1={PAD} y2={PAD} stroke={n(0.1)} strokeWidth={1} />
            <Line x1={0} x2={w} y1={H - PAD} y2={H - PAD} stroke={n(0.1)} strokeWidth={1} />
            <Line x1={0} x2={w} y1={H / 2} y2={H / 2} stroke={n(0.22)} strokeWidth={1} />
            <Path d={area} fill={accent} opacity={0.16} />
            <Path d={line} fill="none" stroke={ink ?? accent} strokeWidth={3} strokeLinecap="round" />
            {pts.map(([x, y], i) => (
              <Circle key={i} cx={x} cy={y} r={8} fill={ink ? accent : dark ? '#FFFFFF' : onAccent} stroke={ink ?? accent} strokeWidth={3} />
            ))}
          </Svg>
        )}
        {w > 0 && (
          <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
            {HALL_KEYS.map((k) => (
              <Zone key={k} k={k} label={t(`hall.${k}` as const)} value={hall[k]} />
            ))}
          </View>
        )}
        <Text style={[styles.mark, { top: 0, color: soft }]}>{t('hall.high')}</Text>
        <Text style={[styles.mark, { bottom: 0, color: soft }]}>{t('hall.low')}</Text>
      </View>
      <View style={{ flexDirection: 'row', marginTop: 6 }}>
        {HALL_KEYS.map((k) => (
          <View key={k} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ color: text, fontSize: 12, fontWeight: '700' }}>{t(`hall.${k}` as const)}</Text>
            <Text style={{ color: soft, fontSize: 11, fontVariant: ['tabular-nums'] }}>{Math.round(hall[k] * 100)}%</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// One point's touch column, the full height: the finger's height is the level
function Zone({ k, label, value }: { k: HallKey; label: string; value: number }) {
  const last = useSharedValue(value);
  useEffect(() => {
    last.value = value;
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (y: number) => {
    'worklet';
    const raw = 1 - (y - PAD) / (H - 2 * PAD);
    const v = Math.max(0, Math.min(1, Math.round(raw * 20) / 20));
    if (v === last.value) return;
    if (Math.round(v * 10) !== Math.round(last.value * 10)) scheduleOnRN(tick);
    last.value = v;
    scheduleOnRN(setHallLevel, k, v);
  };
  const pan = usePanGesture({
    activeOffsetY: [-3, 3],
    failOffsetX: [-18, 18],
    onActivate: (e) => {
      'worklet';
      set(e.y);
    },
    onUpdate: (e) => {
      'worklet';
      set(e.y);
    },
  });
  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false}
        style={{ flex: 1 }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: `${Math.round(value * 100)}%` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => setHallLevel(k, value + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))}
      />
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  mark: { position: 'absolute', right: 0, fontSize: 11 },
});
