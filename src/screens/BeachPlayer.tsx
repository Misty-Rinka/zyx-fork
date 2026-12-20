// Beach player (20/12, Tyson's idea): the song's cover is the sand, lying across the top left of the screen; the sea,
// in the cover's colour, runs up it from the bottom right. The lyric sits on the water in three rows that stay where
// they are, level and straight; each letter leans over as a swell reaches it and stands up again behind it.
//   sand   the cover picture (a plain RN image)
//   sea    one Skia shader over the whole screen (beachWater.ts), clear over the sand
//   words  one animated view per letter, turned by the same swell formula as the shader, so a letter leans exactly
//          when the bright crest in the water reaches it
// Upright only, Lab only (NowPlayingScreen offers it). No time bar yet and nothing special for songs without lyrics
// (they show the title and the artist on the water): both are still to be designed.
// Motion: the water and the words run on the UI thread from one clock. It stops while the player is closed or
// moving, slows and flattens while the song is paused, and the words stand still with Reduce Motion on.
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/T';
import { Tap } from '../components/Tap';
import { SmartImage } from '../components/Cover';
import { QueueSheet } from '../components/QueueSheet';
import { CloseZone, usePlayerTransition } from '../components/PlayerTransition';
import { useSoundSheet } from '../components/SoundSheet';
import { useScreenSize } from '../components/ScreenSize';
import { getLiveRate, useFxMode, useFxSpeed } from '../player/fxEngine';
import { playClock, usePlayerPick } from '../player/PlayerProvider';
import { useLyrics } from '../music/lyrics';
import { useCoverTint } from '../theme/coverTint';
import { useT } from '../i18n';
import { WATER_SKSL, shoreOf, swellPhase } from './beachWater';

let effect: ReturnType<typeof Skia.RuntimeEffect.Make> | undefined;
const water = () => (effect === undefined ? (effect = Skia.RuntimeEffect.Make(WATER_SKSL)) : effect);

const rgb = (hex: string | undefined, fallback: number[]) => {
  const m = hex && /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);

// One letter on the water. It keeps its place and its baseline: the row stays a straight, level line. When a swell
// reaches it, it leans over with the push of the water (turning about its foot) and stands up again once the crest
// has passed, so the lean runs along the row with the wave (Tyson 20/12: level rows, no bobbing)
const LEAN = 0.24; // radians at the crest, about 14°
function Letter({ ch, big, time, lift, ox, oy, rowY, wx, wy, toX, toY }: { ch: string; big: boolean; time: SharedValue<number>; lift: SharedValue<number>; ox: number; oy: number; rowY: SharedValue<number>; wx: SharedValue<number>; wy: SharedValue<number>; toX: number; toY: number }) {
  const cx = useSharedValue(0);
  const st = useAnimatedStyle(() => {
    const ph = swellPhase(ox + wx.value + cx.value, oy + rowY.value + wy.value, time.value, toX, toY);
    const crest = Math.max(0, Math.sin(ph));
    // the water moves towards the sand (up and to the left): the letter's head goes that way
    return { transform: [{ rotate: `${(toX < 0 ? -1 : 1) * LEAN * lift.value * crest * crest}rad` }] };
  });
  return (
    <Animated.View
      onLayout={(e) => {
        const l = e.nativeEvent.layout;
        cx.value = l.x + l.width / 2;
      }}
      style={[{ transformOrigin: '50% 100%' }, st]}
    >
      <Text style={big ? styles.big : styles.small}>{ch}</Text>
    </Animated.View>
  );
}

// A word: its letters side by side, kept together when the row wraps
function Word({ text, big, time, lift, ox, oy, rowY, toX, toY }: { text: string; big: boolean; time: SharedValue<number>; lift: SharedValue<number>; ox: number; oy: number; rowY: SharedValue<number>; toX: number; toY: number }) {
  const wx = useSharedValue(0);
  const wy = useSharedValue(0);
  const letters = useMemo(() => Array.from(text.normalize('NFC')), [text]);
  return (
    <View
      onLayout={(e) => {
        const l = e.nativeEvent.layout;
        wx.value = l.x;
        wy.value = l.y + l.height / 2;
      }}
      style={{ flexDirection: 'row' }}
    >
      {letters.map((ch, i) => (
        <Letter key={`${i}${ch}`} ch={ch} big={big} time={time} lift={lift} ox={ox} oy={oy} rowY={rowY} wx={wx} wy={wy} toX={toX} toY={toY} />
      ))}
    </View>
  );
}

function Row({ text, big, time, lift, ox, oy, toX, toY }: { text: string; big: boolean; time: SharedValue<number>; lift: SharedValue<number>; ox: number; oy: number; toX: number; toY: number }) {
  const rowY = useSharedValue(0);
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      onLayout={(e) => {
        rowY.value = e.nativeEvent.layout.y;
      }}
      accessible
      accessibilityLabel={text}
      style={styles.row}
    >
      {words.map((w, i) => (
        <Word key={`${i}${w}`} text={w} big={big} time={time} lift={lift} ox={ox} oy={oy} rowY={rowY} toX={toX} toY={toY} />
      ))}
    </Animated.View>
  );
}

export function BeachNowPlaying({
  onClose, queueIcon, shuffleIcon, repeatIcon,
}: {
  onClose: () => void;
  // the classic player's own glyphs, handed in by NowPlayingScreen so every player draws the same icons
  queueIcon: (color: string) => React.ReactNode;
  shuffleIcon: (color: string) => React.ReactNode;
  repeatIcon: (mode: 'off' | 'all' | 'one', color: string) => React.ReactNode;
}) {
  const t = useT();
  const win = useScreenSize();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const stage = usePlayerTransition();
  const pickFx = useSoundSheet();
  const fxMode = useFxMode();
  const fxSpeed = useFxSpeed();
  const fxOn = fxMode !== 'off' || fxSpeed !== 'normal';
  const tint = useCoverTint();
  const { track, isPlaying, duration, loading, togglePlay, next, prev, shuffle, repeat, toggleShuffle, cycleRepeat, liked, toggleLike } = usePlayerPick(
    'track', 'isPlaying', 'duration', 'loading', 'togglePlay', 'next', 'prev', 'shuffle', 'repeat', 'toggleShuffle', 'cycleRepeat', 'liked', 'toggleLike'
  );
  const idle = track.id === 'none';
  const title = idle ? t('np.idleTitle') : track.title;
  const artist = idle ? t('np.idleArtist') : track.artist;
  const isLiked = liked.has(track.id);
  const [queueOpen, setQueueOpen] = useState(false);
  const lyr = useLyrics(track, stage.active, duration);
  void onClose;

  const W = win.width;
  const H = win.height;
  const shore = useMemo(() => shoreOf(W, H), [W, H]);

  // ---- the sea's colours, from the cover: a deep shade of it far out, its bright shade near the sand
  const { deep, shallow, ink } = useMemo(() => {
    const acc = rgb(tint?.accent, [0.3, 0.66, 0.7]);
    const bg = rgb(tint?.bg, [0.05, 0.16, 0.19]);
    const d = mix(bg, acc, 0.22);
    return { deep: d, shallow: mix(acc, [1, 1, 1], 0.12), ink: `rgb(${d.map((v) => Math.round(v * 255 * 0.8)).join(',')})` };
  }, [tint?.accent, tint?.bg]);

  // ---- one clock for the water and the words
  const time = useSharedValue(0);
  const calm = useSharedValue(isPlaying ? 1 : 0.35);
  const lift = useSharedValue(reduced ? 0 : 1); // 0…1: how much of the full lean the letters take
  useEffect(() => {
    calm.value = withTiming(isPlaying ? 1 : 0.35, { duration: 900 });
    lift.value = withTiming(reduced ? 0 : isPlaying ? 1 : 0.4, { duration: 900 });
  }, [isPlaying, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  const frame = useFrameCallback((info) => {
    'worklet';
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    // wrapped once an hour so the shader's sin() keeps its precision (the water gives one small jump then)
    time.value = (time.value + dt * (0.3 + 0.7 * calm.value)) % 3600;
  }, false);
  const running = stage.active && !stage.moving;
  useEffect(() => {
    frame.setActive(running);
  }, [running, frame]);
  const uniforms = useDerivedValue(() => ({ res: [W, H], t: time.value, calm: calm.value, deep, shallow }), [W, H, deep, shallow]);
  const source = water();

  // ---- the three rows: the line being sung, the one before and the one after
  const lines = lyr.status === 'done' && lyr.lyrics?.synced ? lyr.lyrics.lines : null;
  const [at, setAt] = useState(-1);
  useEffect(() => {
    if (!lines || !stage.active) return;
    const tick = () => {
      const now = playClock.at ? playClock.t + (playClock.playing ? ((Date.now() - playClock.at) / 1000) * getLiveRate() : 0) : 0;
      let k = -1;
      for (let i = 0; i < lines.length; i++) {
        const lt = lines[i].t;
        if (lt != null && lt <= now + 0.15) k = i;
        else if (lt != null) break;
      }
      setAt(k);
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [lines, stage.active]);
  const rows: { key: string; text: string; big: boolean }[] = lines
    ? [
        { key: `p${at - 1}`, text: at > 0 ? lines[at - 1].text : '', big: false },
        { key: `c${at}`, text: at >= 0 ? lines[at].text || '♪' : '♪', big: true },
        { key: `n${at + 1}`, text: at + 1 < lines.length ? lines[at + 1].text : '', big: false },
      ]
    : [
        { key: 't', text: title, big: true },
        { key: 'a', text: artist, big: false },
      ];

  const lyLeft = 28;
  const lyTop = Math.round(H * 0.62);
  const colTop = Math.round(H * 0.44);
  const btn = (label: string, onPress: () => void, child: React.ReactNode, solid = false) => (
    <Tap kind="row" radius={24} haptic="light" onPress={onPress} hitSlop={4} accessibilityLabel={label} style={[styles.btn, { backgroundColor: solid ? '#FFFFFF' : 'rgba(255,255,255,0.18)' }]}>
      {child}
    </Tap>
  );

  return (
    <View style={{ flex: 1, backgroundColor: ink }}>
      <StatusBar barStyle="light-content" />
      {/* the sand */}
      {track.thumb ? (
        <SmartImage url={track.thumb} size={Math.round(W * 2)} style={{ position: 'absolute', left: 0, top: 0, width: W, height: Math.round(H * 0.7) }} />
      ) : (
        <View style={{ position: 'absolute', left: 0, top: 0, width: W, height: Math.round(H * 0.7), backgroundColor: '#C9B694' }} />
      )}
      {/* the sea */}
      {source ? (
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Fill>
            <Shader source={source} uniforms={uniforms} />
          </Fill>
        </Canvas>
      ) : (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: Math.round(H * 0.56), bottom: 0, backgroundColor: ink }} />
      )}

      {/* pull down anywhere over the picture to close */}
      <CloseZone>
        <View collapsable={false} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: colTop - 8 }}>
          <View style={[styles.grab, { marginTop: insets.top + 6 }]} />
        </View>
      </CloseZone>

      {/* the lyric, afloat */}
      <View pointerEvents="none" style={{ position: 'absolute', left: lyLeft, top: lyTop, width: W - lyLeft - 92 }}>
        {rows.map((r) => (r.text ? <Row key={r.key} text={r.text} big={r.big} time={time} lift={lift} ox={lyLeft} oy={lyTop} toX={shore.toX} toY={shore.toY} /> : <View key={r.key} style={{ height: 22 }} />))}
      </View>

      {/* the controls, one column on the right */}
      <View style={{ position: 'absolute', right: 20, top: colTop, gap: 12 }}>
        {btn('Like', () => !idle && toggleLike(track.id), <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={22} color="#FFFFFF" />)}
        {btn('Previous', prev, <Ionicons name="play-back" size={22} color="#FFFFFF" />)}
        {btn(isPlaying ? 'Pause' : 'Play', togglePlay, loading ? <ActivityIndicator color={ink} /> : <Ionicons name={isPlaying ? 'pause' : 'play'} size={22} color={ink} />, true)}
        {btn('Next', next, <Ionicons name="play-forward" size={22} color="#FFFFFF" />)}
      </View>

      {/* the song, and the rest of the buttons */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 28, right: 28, bottom: insets.bottom + 74 }}>
        {!!lines && (
          <>
            <Text numberOfLines={1} style={styles.title}>{title}</Text>
            <Text numberOfLines={1} style={styles.artist}>{artist}</Text>
          </>
        )}
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 12, flexDirection: 'row', justifyContent: 'center', gap: 40 }}>
        <Tap kind="row" radius={22} haptic="select" onPress={toggleShuffle} accessibilityLabel="Shuffle" accessibilityState={{ selected: shuffle }} style={styles.icon}>
          {shuffleIcon(shuffle ? '#FFFFFF' : 'rgba(255,255,255,0.55)')}
        </Tap>
        <Tap kind="row" radius={22} onPress={pickFx} accessibilityLabel={t('fx.title')} style={styles.icon}>
          <Ionicons name={fxOn ? 'headset' : 'headset-outline'} size={24} color={fxOn ? '#FFFFFF' : 'rgba(255,255,255,0.55)'} />
        </Tap>
        <Tap kind="row" radius={22} onPress={() => setQueueOpen(true)} accessibilityLabel={t('queue.title')} style={styles.icon}>
          {queueIcon('rgba(255,255,255,0.8)')}
        </Tap>
        <Tap kind="row" radius={22} haptic="select" onPress={cycleRepeat} accessibilityLabel="Repeat" accessibilityState={{ selected: repeat !== 'off' }} style={styles.icon}>
          {repeatIcon(repeat, repeat !== 'off' ? '#FFFFFF' : 'rgba(255,255,255,0.55)')}
        </Tap>
      </View>
      <QueueSheet visible={queueOpen} onClose={() => setQueueOpen(false)} />
    </View>
  );
}

const shadow = { textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 } as const;
const styles = StyleSheet.create({
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.7)' },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 7, rowGap: 2, marginVertical: 5 },
  // a little see-through: the water shows faintly through the words
  big: { color: 'rgba(255,255,255,0.82)', fontSize: 25, fontWeight: '800', lineHeight: 31, ...shadow },
  small: { color: 'rgba(255,255,255,0.42)', fontSize: 16, fontWeight: '700', lineHeight: 22, ...shadow },
  btn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', ...shadow },
  artist: { color: 'rgba(255,255,255,0.7)', fontSize: 14, ...shadow },
});
