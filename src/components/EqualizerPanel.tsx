// Equalizer controls (20/12, Tyson's approved mock): shown inside the Audio mode sheet while the equalizer is on.
//   Simple     a curve through 6 points; drag a point up or down
//   Advanced   10 columns; drag a column up or down
// Under either: one frame with the presets (Flat, Bass, Vocal, Custom). Dragging a band of a ready-made preset moves
// the pick to Custom (fxEngine.setEqBand does that). The sound itself is fxEngine's; this file only draws and reports.
// Motion: none of its own. A band follows the finger 1:1 in half-dB steps, with a light tick at each whole step change.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import { Text } from './T';
import { Tap } from './Tap';
import { useT } from '../i18n';
import { EQ_FREQS, EQ_MAX, EQ_PRESETS, eqGains, setEqBand, setEqKind, setEqPreset, useEq, type EqKind } from '../player/fxEngine';

const hz = (f: number) => (f >= 1000 ? `${f / 1000}k`.replace('.', ',') : String(f));
const tick = () => {
  Haptics.selectionAsync().catch(() => {});
};

// dark: the panel behind is dark (the glass sheet, a dark Dot / Material panel); false on Pop and the light skins.
// accent / onAccent: the fill and the text of what is picked (Dot passes black / white, it has no accent colour)
// ink: Pop only. Frames and the picked cell get the ink outline, the curve is drawn in ink, the dots are accent with an ink ring
export function EqualizerPanel({ text, soft, accent, onAccent, dark = true, ink }: { text: string; soft: string; accent: string; onAccent: string; dark?: boolean; ink?: string }) {
  const n = (a: number) => (dark ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`);
  const knob = dark ? '#FFFFFF' : text;
  const t = useT();
  const eq = useEq();
  const [w, setW] = useState(0);
  const gains = eqGains(eq);
  const freqs = EQ_FREQS[eq.kind];
  const simple = eq.kind === 'simple';
  const H = simple ? 150 : 132; // the draggable height
  const PAD = 15; // room above +12 and below −12
  const K = (H / 2 - PAD) / EQ_MAX; // points per dB
  const col = w > 0 ? w / freqs.length : 0;

  // kind="row": with Glass for all a painted "button" becomes Apple glass, which is not drawn inside this fading sheet
  const seg = (items: { key: string; label: string; on: boolean; run: () => void }[], filled: boolean) => (
    <View style={[styles.frame, { backgroundColor: ink ? '#FFFFFF' : dark ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.08)' }, !!ink && { borderWidth: 2, borderColor: ink }]}>
      {items.map((it) => (
        <Tap key={it.key} kind="row" radius={17} haptic="select" onPress={it.run} accessibilityLabel={it.label} accessibilityState={{ selected: it.on }} style={[styles.cell, it.on && { backgroundColor: filled || ink ? accent : dark ? 'rgba(255,255,255,0.22)' : '#FFFFFF' }, it.on && !!ink && { borderWidth: 2, borderColor: ink }]}>
          <Text numberOfLines={1} style={{ color: it.on ? (filled || ink ? onAccent : text) : soft, fontSize: 13, fontWeight: '700' }}>{it.label}</Text>
        </Tap>
      ))}
    </View>
  );

  // the curve of the Simple look: a smooth line through the 6 points
  let line = '';
  let area = '';
  if (simple && col > 0) {
    const pts = gains.map((g, i) => [col * (i + 0.5), H / 2 - g * K] as const);
    line = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      line += ` C${x0 + col / 2} ${y0} ${x1 - col / 2} ${y1} ${x1} ${y1}`;
    }
    area = `${line} L${pts[pts.length - 1][0]} ${H} L${pts[0][0]} ${H} Z`;
  }

  return (
    <View style={{ paddingBottom: 16 }}>
      {seg(
        (['simple', 'advanced'] as EqKind[]).map((k) => ({ key: k, label: t(k === 'simple' ? 'eq.simple' : 'eq.advanced'), on: eq.kind === k, run: () => setEqKind(k) })),
        false
      )}
      <View style={{ marginTop: 14 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {!simple && (
          <View style={{ flexDirection: 'row', height: 16 }}>
            {gains.map((g, i) => (
              <Text key={i} style={{ flex: 1, textAlign: 'center', color: g ? text : soft, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                {g > 0 ? `+${g}` : String(g)}
              </Text>
            ))}
          </View>
        )}
        <View style={{ height: H, marginTop: simple ? 0 : 6 }}>
          {w > 0 && simple && (
            <Svg width={w} height={H} style={StyleSheet.absoluteFill}>
              <Line x1={0} x2={w} y1={PAD} y2={PAD} stroke={n(0.1)} strokeWidth={1} />
              <Line x1={0} x2={w} y1={H - PAD} y2={H - PAD} stroke={n(0.1)} strokeWidth={1} />
              <Line x1={0} x2={w} y1={H / 2} y2={H / 2} stroke={n(0.22)} strokeWidth={1} />
              <Path d={area} fill={accent} opacity={0.16} />
              <Path d={line} fill="none" stroke={ink ?? accent} strokeWidth={3} strokeLinecap="round" />
              {gains.map((g, i) => (
                <Circle key={i} cx={col * (i + 0.5)} cy={H / 2 - g * K} r={8} fill={ink ? accent : dark ? '#FFFFFF' : onAccent} stroke={ink ?? accent} strokeWidth={3} />
              ))}
            </Svg>
          )}
          {w > 0 && !simple && (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
              {gains.map((g, i) => {
                const h = Math.abs(g) * K;
                return (
                  <View key={i} style={{ flex: 1, alignItems: 'center' }}>
                    <View style={[{ width: 12, height: H, borderRadius: 6, backgroundColor: n(0.12) }, !!ink && { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: ink }]}>
                      <View style={{ position: 'absolute', left: 0, width: 12, top: g >= 0 ? H / 2 - h : H / 2, height: h, borderRadius: 6, backgroundColor: accent }} />
                      <View style={[styles.thumb, { top: H / 2 - g * K - 10, backgroundColor: knob }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
          {/* one touch column per band, the full height: easier to hit than a 16 pt dot */}
          {w > 0 && (
            <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
              {freqs.map((f, i) => (
                <BandZone key={`${eq.kind}${i}`} i={i} h={H} k={K} label={`${hz(f)} Hz`} value={gains[i]} />
              ))}
            </View>
          )}
          {simple && (
            <>
              <Text style={[styles.mark, { top: 0, color: soft }]}>+{EQ_MAX} dB</Text>
              <Text style={[styles.mark, { bottom: 0, color: soft }]}>−{EQ_MAX} dB</Text>
            </>
          )}
        </View>
        <View style={{ flexDirection: 'row', marginTop: 6 }}>
          {freqs.map((f) => (
            <Text key={f} style={{ flex: 1, textAlign: 'center', color: soft, fontSize: 11 }}>
              {hz(f)}
            </Text>
          ))}
        </View>
      </View>
      <View style={{ marginTop: 14 }}>
        {seg(
          EQ_PRESETS.map((p) => ({ key: p, label: t(`eq.${p}` as const), on: eq.preset[eq.kind] === p, run: () => setEqPreset(p) })),
          true
        )}
      </View>
    </View>
  );
}

// One band's touch area. The finger's height in the column is the gain; steps of half a dB
function BandZone({ i, h, k, label, value }: { i: number; h: number; k: number; label: string; value: number }) {
  const last = useSharedValue(value);
  useEffect(() => {
    last.value = value; // a preset or the other look changed it
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (y: number) => {
    'worklet';
    const raw = (h / 2 - y) / k;
    const db = Math.max(-EQ_MAX, Math.min(EQ_MAX, Math.round(raw * 2) / 2));
    if (db === last.value) return;
    if (Math.round(db) !== Math.round(last.value)) scheduleOnRN(tick);
    last.value = db;
    scheduleOnRN(setEqBand, i, db);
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
        accessibilityValue={{ text: `${value > 0 ? '+' : ''}${value} dB` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => setEqBand(i, value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
      />
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  frame: { flexDirection: 'row', padding: 3, borderRadius: 20 },
  cell: { flex: 1, minWidth: 0, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  thumb: { position: 'absolute', left: -4, width: 20, height: 20, borderRadius: 10, boxShadow: '0px 2px 6px rgba(0,0,0,0.35)' },
  mark: { position: 'absolute', right: 0, fontSize: 11 },
});
