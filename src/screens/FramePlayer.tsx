// "Frame" player look (22/12, Tyson; approved mock: player-khung-vuong-4, play button A). Upright only, Lab only.
//  - the artist at the very top, between close and like; the cover in a rounded square with the time running round it
//    (drag the line to seek); the song's name under it
//  - below, three columns: a standing volume bar on the left, the lyrics in the middle, and on the right, top to bottom,
//    shuffle, previous, play, next, repeat. A small pill under them: add to playlist, audio mode, queue
//  - a song without lyrics shows the next songs in the queue in the middle instead
//  - the background is a gradient of the cover's own colours. The strongest one fills the screen and darkens downwards; the
//    others only glow from the sides, each as strongly as it is present in the picture (equal shares turned blue covers brown)
//  - buttons are see-through white. That looks the same as frosted glass here, because the background is already smooth, and
//    costs nothing to draw. Only play has a solid colour, the cover's accent, the same as the time line
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/T';
import { Tap } from '../components/Tap';
import { SmartImage } from '../components/Cover';
import { LyricsView } from '../components/LyricsView';
import { PlayPauseGlyph, SkipGlyph } from '../components/PlayerIcons';
import { QueueSheet } from '../components/QueueSheet';
import { useActionSheet } from '../components/ActionSheet';
import { useSoundSheet } from '../components/SoundSheet';
import { useScreenSize } from '../components/ScreenSize';
import { CloseZone, usePlayerTransition } from '../components/PlayerTransition';
import { hapticTick } from '../components/haptics';
import { useFxMode, useFxSpeed } from '../player/fxEngine';
import { usePlayerPick, useProgress } from '../player/PlayerProvider';
import { useLyrics } from '../music/lyrics';
import { audio, musicSupported } from '../music/lazy';
import { useCoverGradient, type CoverGradient } from '../theme/coverGradient';
import { useT } from '../i18n';
import { Ring, ringFraction, setScrubSec, useScrubSec, type Pal } from './HaloPlayer';

const GLASS = 'rgba(255,255,255,0.17)';
const SOFT = 'rgba(255,255,255,0.72)';
const ON = 'rgba(255,255,255,0.92)'; // shuffle / repeat switched on
const EASY = { duration: 450 };
const fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

// ---- colours
type Hsl = [number, number, number];
const toHsl = ([r, g, b]: number[]): Hsl => {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return [h, l > 0.5 ? d / (2 - max - min) : d / (max + min), l];
};
const toRgb = ([h, s, l]: Hsl) => {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
};
const css = (c: Hsl) => `rgb(${toRgb(c).map((v) => Math.round(v * 255)).join(',')})`;
const lum = (c: Hsl) => {
  const [r, g, b] = toRgb(c).map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// White words lie on it: a bright yellow or mint is taken down until they read well
const tame = (c: Hsl): Hsl => {
  let [h, s, l] = c;
  while (l > 0.12 && lum([h, s, l]) > 0.24) l -= 0.02;
  return [h, s, l];
};
type Scene = { top: string; deep: string; end: string; side: string; sideA: number; third: string; thirdA: number; accent: string; ink: string };
function sceneOf(g: CoverGradient | null): Scene {
  const rgb = g?.rgb ?? [[0.2, 0.2, 0.26]];
  const share = g?.share ?? [];
  const [h, s, l] = toHsl(rgb[0]);
  const at = (i: number, turn: number, rest: number): [string, number] =>
    i < share.length ? [css(tame(toHsl(rgb[i]))), Math.min(0.92, Math.max(0.3, share[i] * 3))] : [css(tame([h + turn, s, 0.4])), rest];
  const [side, sideA] = at(1, 28, 0.55);
  const [third, thirdA] = at(2, -24, 0.45);
  const accent = g?.accent ?? 'rgb(236,234,228)';
  const ah = toHsl((accent.match(/[\d.]+/g) ?? ['236', '234', '228']).slice(0, 3).map((v) => Number(v) / 255));
  return {
    top: css(tame([h, s, Math.min(0.46, Math.max(0.3, l * 1.12))])),
    deep: css([h, Math.min(s, 0.7), 0.15]),
    end: css([h, Math.min(s, 0.7), 0.075]),
    side, sideA, third, thirdA, accent,
    ink: css([ah[0], ah[1] * 0.8, 0.13]),
  };
}

const Backdrop = React.memo(function Backdrop({ scene: c, W, H, id }: { scene: Scene; W: number; H: number; id: string }) {
  const glow = (name: string, cx: number, cy: number, color: string, a: number) => (
    <RadialGradient id={`${id}-${name}`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={W * 0.88}>
      <Stop offset="0" stopColor={color} stopOpacity={a} />
      <Stop offset="0.48" stopColor={color} stopOpacity={a * 0.45} />
      <Stop offset="1" stopColor={color} stopOpacity={0} />
    </RadialGradient>
  );
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`${id}-base`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.top} />
          <Stop offset="0.26" stopColor={c.top} />
          <Stop offset="0.72" stopColor={c.deep} />
          <Stop offset="1" stopColor={c.end} />
        </LinearGradient>
        {glow('side', W, H * 0.3, c.side, c.sideA)}
        {glow('third', 0, H * 0.58, c.third, c.thirdA)}
      </Defs>
      <Rect width={W} height={H} fill={`url(#${id}-base)`} />
      <Rect width={W} height={H} fill={`url(#${id}-third)`} />
      <Rect width={W} height={H} fill={`url(#${id}-side)`} />
    </Svg>
  );
});

// The two times under the frame. Only this reads the playing time, so the screen does not redraw with it
const Times = React.memo(function Times({ duration }: { duration: number }) {
  const playing = useProgress();
  const held = useScrubSec();
  const now = held >= 0 ? held : playing;
  return (
    <>
      <Text style={styles.time}>{fmt(duration ? Math.min(now, duration) : now)}</Text>
      <Text style={styles.time}>{fmt(duration)}</Text>
    </>
  );
});

// The standing volume bar. It moves with the finger from where it is (as in the iPhone's Control Centre): touching it low
// or high never makes the sound jump
function VolumeBar({ width, height, ink }: { width: number; height: number; ink: string }) {
  const [vol, setVol] = useState(() => (musicSupported ? audio().getUserVolume() : 0.64));
  const v = useSharedValue(vol);
  const from = useSharedValue(vol);
  const apply = useCallback((x: number) => {
    setVol(x);
    if (musicSupported) audio().setUserVolume(x);
  }, []);
  const step = (d: number) => {
    const x = Math.min(1, Math.max(0, vol + d));
    v.value = x;
    apply(x);
  };
  const pan = usePanGesture({
    minDistance: 3,
    onActivate: () => {
      'worklet';
      from.value = v.value;
    },
    onUpdate: (e) => {
      'worklet';
      const x = Math.min(1, Math.max(0, from.value - e.translationY / height));
      if ((x === 0 || x === 1) && x !== v.value) scheduleOnRN(hapticTick);
      v.value = x;
      scheduleOnRN(apply, x);
    },
  });
  const fill = useAnimatedStyle(() => ({ transform: [{ translateY: height * (1 - v.value) }] }));
  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Volume"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(vol * 100) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1)}
        style={{ width, height, borderRadius: width / 2, overflow: 'hidden', backgroundColor: GLASS }}
      >
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, height, backgroundColor: 'rgba(255,255,255,0.5)' }, fill]} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 11, alignItems: 'center' }}>
          <Ionicons name={vol === 0 ? 'volume-mute' : vol < 0.5 ? 'volume-low' : 'volume-high'} size={17} color={vol * height > 26 ? ink : '#FFFFFF'} />
        </View>
      </View>
    </GestureDetector>
  );
}

export function FrameNowPlaying({
  onClose, playlistIcon, queueIcon, shuffleIcon, repeatIcon,
}: {
  onClose: () => void;
  // the classic player's own glyphs, handed in by NowPlayingScreen so every player draws the same icons
  playlistIcon: (color: string) => React.ReactNode;
  queueIcon: (color: string) => React.ReactNode;
  shuffleIcon: (color: string) => React.ReactNode;
  repeatIcon: (mode: 'off' | 'all' | 'one', color: string) => React.ReactNode;
}) {
  const t = useT();
  const { width: W, height: H } = useScreenSize();
  const insets = useSafeAreaInsets();
  const stage = usePlayerTransition();
  const sheet = useActionSheet();
  const pickFx = useSoundSheet();
  const fxMode = useFxMode();
  const fxSpeed = useFxSpeed();
  const fxOn = fxMode !== 'off' || fxSpeed !== 'normal';
  const { track, isPlaying, duration, loading, togglePlay, next, prev, seekTo, shuffle, repeat, toggleShuffle, cycleRepeat, liked, toggleLike, queue, index, jumpTo } = usePlayerPick(
    'track', 'isPlaying', 'duration', 'loading', 'togglePlay', 'next', 'prev', 'seekTo', 'shuffle', 'repeat', 'toggleShuffle', 'cycleRepeat', 'liked', 'toggleLike', 'queue', 'index', 'jumpTo'
  );
  const idle = track.id === 'none';
  const title = idle ? t('np.idleTitle') : track.title;
  const artist = idle ? t('np.idleArtist') : track.artist;
  const isLiked = liked.has(track.id);
  const [queueOpen, setQueueOpen] = useState(false);
  const lyr = useLyrics(track, stage.active, duration);

  // ---- colours: the new song's fade in over the old one's
  const grad = useCoverGradient(track.thumb?.replace(/=(w\d+-h\d+|s\d+)/, '=w120-h120'));
  const scene = useMemo(() => sceneOf(grad), [grad]);
  const [layers, setLayers] = useState([{ id: 0, scene }]);
  useEffect(() => {
    setLayers((a) => (a[a.length - 1].scene === scene ? a : [a[a.length - 1], { id: a[a.length - 1].id + 1, scene }]));
  }, [scene]);
  const pal = useMemo<Pal>(
    () => ({ bg: scene.top, fg: '#FFFFFF', soft: SOFT, track: 'rgba(255,255,255,0.24)', ring: scene.accent, tonal: GLASS, on: scene.accent, light: false, pop: false, head: scene.accent, onBg: ON, onInk: scene.deep }),
    [scene]
  );

  // ---- layout: the pill and the columns are placed from the bottom, the frame takes what is left above them
  const k = Math.min(1.16, Math.max(0.82, (H - insets.top - insets.bottom) / 734));
  const PILL = 52;
  const pillTop = H - Math.max(insets.bottom + 8, 16) - PILL;
  const colH = Math.round(272 * k);
  const colTop = pillTop - 16 - colH;
  const headTop = insets.top + 4;
  const under = 82; // the times, the name and the gaps round them
  const room = colTop - (headTop + 44 + 8) - under;
  const S = Math.round(Math.min(W * 0.74, room));
  const stageTop = headTop + 44 + 8 + Math.max(0, (room - S) / 2);
  const corner = Math.round(S * 0.17);
  const IN = 18; // from the line's outer edge to the cover
  const COL = Math.round(Math.min(68, W * 0.165));
  const VOL = 36;
  const EDGE = 20;

  // ---- seek: drag the line round the cover, or tap it
  const scrub = useSharedValue(-1);
  const sec = useSharedValue(-1);
  const BAND = 14; // the touch area reaches this far outside the line
  const commit = useCallback((f: number) => {
    seekTo(f * duration);
    setTimeout(() => setScrubSec(-1), 350); // the player's clock needs a moment; without it the number flicks back
  }, [duration, seekTo]);
  const cancel = useCallback(() => setScrubSec(-1), []);
  const seek = usePanGesture({
    enabled: !idle && duration > 0,
    minDistance: 2,
    onActivate: (e) => {
      'worklet';
      scrub.value = ringFraction(e.x - BAND, e.y - BAND, S);
      scheduleOnRN(hapticTick);
    },
    onUpdate: (e) => {
      'worklet';
      const f = ringFraction(e.x - BAND, e.y - BAND, S);
      // past the top the line would jump from the end to the start: it waits there instead
      if (Math.abs(f - scrub.value) > 0.5) return;
      scrub.value = f;
      const x = Math.floor(f * duration);
      if (x !== sec.value) {
        sec.value = x;
        scheduleOnRN(setScrubSec, x);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (scrub.value >= 0 && !e.canceled) scheduleOnRN(commit, scrub.value);
      else scheduleOnRN(cancel);
    },
    onFinalize: () => {
      'worklet';
      scrub.value = -1;
      sec.value = -1;
    },
  });

  const lyrics = useMemo(() => <LyricsView status={lyr.status} lyrics={lyr.lyrics} onSeek={seekTo} scale={0.63 * Math.min(1.08, k)} fadeStops={[0.2, 0.8]} />, [lyr.status, lyr.lyrics, seekTo, k]);
  const noWords = lyr.status === 'done' && !lyr.lyrics;
  const rest = useMemo(() => (noWords ? queue.slice(index + 1, index + 13) : []), [noWords, queue, index]);

  const tile = (label: string, h: number, onPress: () => void, child: React.ReactNode, on?: boolean) => (
    <Tap kind="button" radius={h * 0.36} haptic="light" onPress={onPress} hitSlop={3} accessibilityLabel={label} accessibilityState={on == null ? undefined : { selected: on }} style={[styles.mid, { width: COL, height: Math.round(h * k), borderRadius: Math.round(h * 0.36), backgroundColor: on ? ON : GLASS }]}>
      {child}
    </Tap>
  );
  const small = (label: string, onPress: () => void, child: React.ReactNode) => (
    <Tap kind="button" radius={PILL / 2} haptic="select" onPress={onPress} accessibilityLabel={label} style={[styles.mid, { width: 54, height: PILL }]}>
      {child}
    </Tap>
  );

  return (
    <View style={{ flex: 1, backgroundColor: scene.deep, overflow: 'hidden' }}>
      {stage.active ? <StatusBar barStyle="light-content" /> : null}
      {layers.map((l, i) => (
        <Animated.View key={l.id} entering={i ? FadeIn.duration(EASY.duration) : undefined} pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Backdrop id={`frame${l.id}`} scene={l.scene} W={W} H={H} />
        </Animated.View>
      ))}
      {/* pull down anywhere above the columns to close */}
      <CloseZone>
        <View collapsable={false} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: colTop - 6 }} />
      </CloseZone>

      <View pointerEvents="box-none" style={[styles.head, { top: headTop }]}>
        <Tap kind="button" radius={22} onPress={onClose} accessibilityLabel={t('common.close')} style={styles.corner}>
          <Ionicons name="chevron-down" size={26} color="#FFFFFF" />
        </Tap>
        <Text pointerEvents="none" numberOfLines={1} style={styles.artist}>{artist}</Text>
        <Tap kind="button" radius={22} haptic="light" onPress={() => !idle && toggleLike(track.id)} accessibilityLabel="Like" accessibilityState={{ selected: isLiked }} style={styles.corner}>
          <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={26} color={isLiked ? scene.accent : '#FFFFFF'} />
        </Tap>
      </View>

      {/* the line's touch band lies under the cover, so only the edge seeks and the cover still closes the player */}
      <GestureDetector gesture={seek}>
        <View collapsable={false} style={{ position: 'absolute', left: (W - S) / 2 - BAND, top: stageTop - BAND, width: S + BAND * 2, height: S + BAND * 2 }}>
          <View pointerEvents="none" style={{ position: 'absolute', left: BAND, top: BAND, width: S, height: S }}>
            <Ring size={S} pal={pal} duration={duration} scrub={scrub} corner={corner} />
          </View>
        </View>
      </GestureDetector>
      <CloseZone>
        <View collapsable={false} style={{ position: 'absolute', left: (W - S) / 2 + IN, top: stageTop + IN, width: S - IN * 2, height: S - IN * 2, borderRadius: corner - 5, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.2)', alignItems: 'center', justifyContent: 'center' }}>
          {track.thumb ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><SmartImage url={track.thumb} size={Math.round(S * 3)} style={StyleSheet.absoluteFill} /></View> : <Ionicons name="musical-notes" size={56} color={SOFT} />}
        </View>
      </CloseZone>

      <View pointerEvents="none" style={[styles.times, { left: (W - S) / 2 + 2, width: S - 4, top: stageTop + S + 5 }]}>
        <Times duration={duration} />
      </View>
      <Text pointerEvents="none" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} style={[styles.title, { top: stageTop + S + 26 }]}>{title}</Text>

      <View style={{ position: 'absolute', left: EDGE + VOL + 16, right: EDGE + COL + 14, top: colTop, height: colH }}>
        {rest.length ? (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 11, paddingVertical: 2 }}>
            <Text style={{ color: scene.accent, fontSize: 14, fontWeight: '600' }}>{t('queue.next')}</Text>
            {rest.map((q) => (
              <Tap key={q.qid} kind="row" radius={10} onPress={() => jumpTo(q.qid)} accessibilityLabel={`${q.title}, ${q.artist}`} style={styles.song}>
                {q.thumb ? <SmartImage url={q.thumb} size={120} style={styles.thumb} /> : <View style={[styles.thumb, { backgroundColor: GLASS }]} />}
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '600' }}>{q.title}</Text>
                  <Text numberOfLines={1} style={{ color: SOFT, fontSize: 12.5, marginTop: 1 }}>{q.artist}</Text>
                </View>
              </Tap>
            ))}
          </ScrollView>
        ) : (
          lyrics
        )}
      </View>

      {/* above the lyrics: their list is a little wider than the text and would take its touches */}
      <View style={{ position: 'absolute', left: EDGE, top: colTop }}>
        <VolumeBar key={colH} width={VOL} height={colH} ink={scene.deep} />
      </View>

      <View style={{ position: 'absolute', right: EDGE, top: colTop, height: colH, justifyContent: 'space-between' }}>
        {tile('Shuffle', 40, toggleShuffle, shuffleIcon(shuffle ? scene.deep : '#FFFFFF'), shuffle)}
        {tile('Previous', 46, prev, <SkipGlyph size={24} dir="back" />)}
        <Tap kind="button" radius={22} haptic="light" onPress={togglePlay} hitSlop={3} accessibilityLabel={isPlaying ? 'Pause' : 'Play'} style={[styles.mid, { width: COL, height: Math.round(72 * k), borderRadius: 23, backgroundColor: scene.accent }]}>
          {loading ? <ActivityIndicator color={scene.ink} /> : <PlayPauseGlyph playing={isPlaying} size={28} color={scene.ink} />}
        </Tap>
        {tile('Next', 46, next, <SkipGlyph size={24} dir="forward" />)}
        {tile(repeat === 'one' ? 'Repeat one' : 'Repeat', 40, cycleRepeat, repeatIcon(repeat, repeat !== 'off' ? scene.deep : '#FFFFFF'), repeat !== 'off')}
      </View>

      <View style={[styles.pill, { top: pillTop, height: PILL, borderRadius: PILL / 2 }]}>
        {small(t('menu.addPlaylist'), () => !idle && sheet.openPlaylists(track), playlistIcon('#FFFFFF'))}
        {small(t('fx.title'), pickFx, <Ionicons name={fxOn ? 'headset' : 'headset-outline'} size={24} color={fxOn ? scene.accent : '#FFFFFF'} />)}
        {small(t('queue.title'), () => setQueueOpen(true), queueIcon('#FFFFFF'))}
      </View>
      <QueueSheet visible={queueOpen} onClose={() => setQueueOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  mid: { alignItems: 'center', justifyContent: 'center', borderCurve: 'continuous' },
  head: { position: 'absolute', left: 12, right: 12, height: 44, flexDirection: 'row', alignItems: 'center' },
  corner: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  artist: { flex: 1, textAlign: 'center', color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  times: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: SOFT, fontSize: 13.5, fontWeight: '500', fontVariant: ['tabular-nums'] },
  title: { position: 'absolute', left: 28, right: 28, textAlign: 'center', color: '#FFFFFF', fontSize: 26, lineHeight: 33, fontWeight: '700', letterSpacing: -0.4 },
  // as wide as its three buttons and no wider (Tyson 22/12)
  pill: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', paddingHorizontal: 8, backgroundColor: GLASS },
  song: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  thumb: { width: 38, height: 38, borderRadius: 10, borderCurve: 'continuous', overflow: 'hidden' },
});
