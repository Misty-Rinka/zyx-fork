// "Minimal" player look (23/12, Tyson; approved mock: ZYX Stack player, boards Minimal). Lab only, upright only.
//  - black, white and one grey. The cover is always black and white too (theme/grayCover.ts)
//  - from the top: close and more; the cover; the song and the artist; the time; the five buttons with play on a grey
//    rounded square; the volume with a square knob; lyrics, like, audio mode, queue
//  - white page in a light theme, black page in a dark one
//  - lyrics: the cover shrinks into the top left corner with the names beside it and the words take the middle. One value
//    does it all on the UI thread: lp, 0 = player, 1 = lyrics
//  - pull down anywhere but on the lyrics to close
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/T';
import { Tap } from '../components/Tap';
import { SmartImage } from '../components/Cover';
import { Slider } from '../components/Slider';
import { LyricsView } from '../components/LyricsView';
import { PlayPauseGlyph, SkipGlyph } from '../components/PlayerIcons';
import { QueueSheet } from '../components/QueueSheet';
import { useSoundSheet } from '../components/SoundSheet';
import { useSongMenu } from '../components/useSongMenu';
import { useScreenSize } from '../components/ScreenSize';
import { CloseZone, usePlayerActive } from '../components/PlayerTransition';
import { useFxMode, useFxSpeed, useReverb } from '../player/fxEngine';
import { usePlayerPick, useProgress } from '../player/PlayerProvider';
import { useLyrics } from '../music/lyrics';
import { localCover } from '../data/downloads';
import { audio, musicSupported } from '../music/lazy';
import { useGrayCover } from '../theme/grayCover';
import { useTheme } from '../theme/ThemeProvider';
import { useT } from '../i18n';
import { lineWidth } from './FramePlayer';

const LIGHT = { page: '#FFFFFF', ink: '#111111', soft: '#6B6B6B', tile: '#D2D2D2', track: '#DEDEDE', off: '#8C8C8C', bar: 'dark-content' as const };
const DARK = { page: '#000000', ink: '#FFFFFF', soft: '#A6A6A6', tile: '#3A3A3A', track: '#333333', off: '#7E7E7E', bar: 'light-content' as const };
type Pal = typeof LIGHT | typeof DARK;
const MOVE = { duration: 520, easing: Easing.bezier(0.32, 0.72, 0, 1) };
const SIDE = 45; // the cover, the time and the volume share these margins
const SMALL = 76; // the cover in the corner
const fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

// Only this reads the playing time, so the screen does not redraw with it
const Timeline = React.memo(function Timeline({ duration, pal, onSeek }: { duration: number; pal: Pal; onSeek: (s: number) => void }) {
  const playing = useProgress();
  const [held, setHeld] = useState(-1);
  const now = held >= 0 ? held * duration : playing;
  return (
    <View pointerEvents={duration > 0 ? 'auto' : 'none'}>
      <Slider
        plain
        value={duration ? Math.min(1, playing / duration) : 0}
        thickness={6}
        fill={pal.ink}
        track={pal.track}
        onChange={setHeld}
        onCommit={(v) => {
          onSeek(v * duration);
          setTimeout(() => setHeld(-1), 350); // the player's clock needs a moment; without it the number flicks back
        }}
      />
      <View style={styles.times}>
        <Text style={[styles.time, { color: pal.soft }]}>{fmt(duration ? Math.min(now, duration) : now)}</Text>
        <Text style={[styles.time, { color: pal.soft }]}>{fmt(duration)}</Text>
      </View>
    </View>
  );
});

const Volume = React.memo(function Volume({ pal }: { pal: Pal }) {
  const [vol, setVol] = useState(() => (musicSupported ? audio().getUserVolume() : 0.52));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Ionicons name="volume-low" size={18} color={pal.ink} />
      <View style={{ flex: 1 }}>
        <Slider
          plain
          knob
          value={vol}
          thickness={4}
          fill={pal.ink}
          track={pal.track}
          onChange={(v) => {
            setVol(v);
            if (musicSupported) audio().setUserVolume(v);
          }}
        />
      </View>
      <Ionicons name="volume-high" size={18} color={pal.ink} />
    </View>
  );
});

export function MinimalNowPlaying({
  onClose, lyricsIcon, queueIcon, shuffleIcon, repeatIcon,
}: {
  onClose: () => void;
  // the classic player's own glyphs, handed in by NowPlayingScreen so every player draws the same icons
  lyricsIcon: (color: string) => React.ReactNode;
  queueIcon: (color: string) => React.ReactNode;
  shuffleIcon: (color: string) => React.ReactNode;
  repeatIcon: (mode: 'off' | 'all' | 'one', color: string) => React.ReactNode;
}) {
  const t = useT();
  const { theme } = useTheme();
  const pal: Pal = theme.colors.glassTint === 'dark' ? DARK : LIGHT;
  const { width: W, height: H } = useScreenSize();
  const insets = useSafeAreaInsets();
  const active = usePlayerActive();
  const songMenu = useSongMenu();
  const pickFx = useSoundSheet();
  const fxMode = useFxMode();
  const fxSpeed = useFxSpeed();
  const reverb = useReverb();
  const fxOn = fxMode !== 'off' || fxSpeed !== 1 || reverb.on;
  const { track, isPlaying, duration, loading, togglePlay, next, prev, seekTo, shuffle, repeat, toggleShuffle, cycleRepeat, liked, toggleLike } = usePlayerPick(
    'track', 'isPlaying', 'duration', 'loading', 'togglePlay', 'next', 'prev', 'seekTo', 'shuffle', 'repeat', 'toggleShuffle', 'cycleRepeat', 'liked', 'toggleLike'
  );
  const idle = track.id === 'none';
  const title = idle ? t('np.idleTitle') : track.title;
  const artist = idle ? t('np.idleArtist') : track.artist;
  const isLiked = liked.has(track.id);
  const gray = useGrayCover(track.thumb, track.thumb ? localCover(track.thumb) : null);
  const [queueOpen, setQueueOpen] = useState(false);
  const reduced = useReducedMotion();
  const [full, setFull] = useState(false); // the lyrics are open
  const [words, setWords] = useState(false); // the lyrics exist (kept until the way back has ended)
  const lp = useSharedValue(0);
  const lyr = useLyrics(track, active, duration);

  // ---- layout: everything under the cover is placed from the bottom, the cover takes what is left above it
  const k = Math.min(1.1, Math.max(0.84, (H - insets.top - insets.bottom) / 760));
  const gap = (n: number) => Math.round(n * k);
  const PLAY = Math.round(76 * k);
  const headTop = insets.top + 4;
  const iconsTop = H - Math.max(insets.bottom + 6, 14) - 48;
  const volTop = iconsTop - gap(12) - 32;
  const rowTop = volTop - gap(14) - PLAY;
  const timeTop = rowTop - gap(14) - 48;
  const long = lineWidth(title, 25) > (W - 56) * 1.08; // too long for one line: two smaller ones
  const nameH = (long ? 50 : 32) + 24;
  const nameTop = timeTop - gap(16) - nameH;
  const roomTop = headTop + 44 + 8;
  const room = nameTop - gap(18) - roomTop;
  const S = Math.round(Math.min(W - SIDE * 2, room));
  const coverX = (W - S) / 2;
  const coverY = Math.round(roomTop + (room - S) / 2);
  const cornerX = 26;
  const wordsTop = roomTop + SMALL + 16;
  const wordsH = timeTop - 12 - wordsTop;

  // ---- player ↔ lyrics
  const open = useCallback(
    (on: boolean) => {
      // the move starts before React builds the lyrics, so it never waits for them
      lp.value = withTiming(on ? 1 : 0, reduced ? { duration: 1 } : MOVE);
      setFull(on);
      if (on) setWords(true);
    },
    [lp, reduced]
  );
  useEffect(() => {
    if (full || !words) return;
    const id = setTimeout(() => setWords(false), MOVE.duration + 60);
    return () => clearTimeout(id);
  }, [full, words]);
  // the player was closed, or the next song has no lyrics: back to the cover
  const gone = !active || (lyr.status === 'done' && !lyr.lyrics);
  useEffect(() => {
    if (gone && full) open(false);
  }, [gone, full, open]);
  const coverMove = useAnimatedStyle(() => ({
    borderRadius: interpolate(lp.value, [0, 1], [S * 0.147, (16 * S) / SMALL]),
    transform: [
      { translateX: (cornerX + SMALL / 2 - (coverX + S / 2)) * lp.value },
      { translateY: (roomTop + SMALL / 2 - (coverY + S / 2)) * lp.value },
      { scale: interpolate(lp.value, [0, 1], [1, SMALL / S]) },
    ],
  }));
  const nameOut = useAnimatedStyle(() => ({ opacity: interpolate(lp.value, [0, 0.35], [1, 0], 'clamp') }));
  // the names ride in beside the cover once it is small enough, so the two never cross
  const nameIn = useAnimatedStyle(() => ({ opacity: interpolate(lp.value, [0.7, 1], [0, 1], 'clamp'), transform: [{ translateX: 24 * (1 - lp.value) }] }));
  const wordsIn = useAnimatedStyle(() => ({ opacity: interpolate(lp.value, [0.4, 0.95], [0, 1], 'clamp'), transform: [{ translateY: 26 * (1 - lp.value) }] }));
  const lyrics = useMemo(() => <LyricsView status={lyr.status} lyrics={lyr.lyrics} onSeek={seekTo} scale={0.86} ink={pal.ink} fadeStops={[0.1, 0.86]} />, [lyr.status, lyr.lyrics, seekTo, pal.ink]);

  const icon = (label: string, onPress: () => void, child: React.ReactNode, on?: boolean) => (
    <Tap kind="button" radius={24} haptic="select" onPress={onPress} accessibilityLabel={label} accessibilityState={on == null ? undefined : { selected: on }} style={styles.icon}>
      {child}
    </Tap>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pal.page, overflow: 'hidden' }}>
      {active ? <StatusBar barStyle={pal.bar} /> : null}
      {/* pull down to close: this zone lies under everything, and the buttons have zones of their own */}
      <CloseZone>
        <View collapsable={false} style={StyleSheet.absoluteFill} />
      </CloseZone>
      <CloseZone>
        <View collapsable={false} style={[styles.head, { top: headTop }]}>
          {icon(t('common.close'), onClose, <Ionicons name="chevron-down" size={26} color={pal.ink} />)}
          {icon(t('halo.more'), () => !idle && songMenu(track), <Ionicons name="ellipsis-horizontal" size={23} color={pal.ink} />)}
        </View>
      </CloseZone>

      <CloseZone>
        <Animated.View collapsable={false} style={[{ position: 'absolute', left: coverX, top: coverY, width: S, height: S, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: pal.tile }, coverMove]}>
          <Pressable disabled={!full} onPress={() => open(false)} accessibilityLabel={full ? t('player.coverBack') : undefined} style={styles.fill}>
            {gray ? (
              <Image source={{ uri: gray }} contentFit="cover" cachePolicy="none" transition={160} style={StyleSheet.absoluteFill} />
            ) : track.thumb && gray === null ? (
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, WEB_GREY]}>
                <SmartImage url={track.thumb} size={Math.round(S * 2)} style={StyleSheet.absoluteFill} />
              </View>
            ) : track.thumb ? null : (
              <Ionicons name="musical-notes" size={56} color={pal.soft} />
            )}
          </Pressable>
        </Animated.View>
      </CloseZone>

      <Animated.View pointerEvents="none" accessibilityElementsHidden={full} importantForAccessibility={full ? 'no-hide-descendants' : 'auto'} style={[{ position: 'absolute', left: 28, right: 28, top: nameTop }, nameOut]}>
        <Text numberOfLines={long ? 2 : 1} style={{ color: pal.ink, textAlign: 'center', fontSize: long ? 19 : 25, lineHeight: long ? 25 : 32, fontWeight: '600', letterSpacing: -0.3 }}>{title}</Text>
        <Text numberOfLines={1} style={{ color: pal.soft, textAlign: 'center', fontSize: 16, lineHeight: 24 }}>{artist}</Text>
      </Animated.View>
      <Animated.View pointerEvents="none" accessibilityElementsHidden={!full} importantForAccessibility={full ? 'auto' : 'no-hide-descendants'} style={[{ position: 'absolute', left: cornerX + SMALL + 14, right: 24, top: roomTop, height: SMALL, justifyContent: 'center' }, nameIn]}>
        <Text numberOfLines={2} style={{ color: pal.ink, fontSize: 19, lineHeight: 24, fontWeight: '600' }}>{title}</Text>
        <Text numberOfLines={1} style={{ color: pal.soft, fontSize: 15, marginTop: 2 }}>{artist}</Text>
      </Animated.View>
      {words ? (
        <Animated.View pointerEvents={full ? 'auto' : 'none'} style={[{ position: 'absolute', left: 28, right: 24, top: wordsTop, height: wordsH }, wordsIn]}>
          {lyrics}
        </Animated.View>
      ) : null}

      <CloseZone>
        <View collapsable={false} style={{ position: 'absolute', left: SIDE, right: SIDE, top: timeTop }}>
          <Timeline key={track.id} duration={idle ? 0 : duration} pal={pal} onSeek={seekTo} />
        </View>
      </CloseZone>
      <CloseZone>
        <View collapsable={false} style={[styles.row, { left: SIDE - 12, right: SIDE - 12, top: rowTop, height: PLAY }]}>
          {icon('Shuffle', toggleShuffle, shuffleIcon(shuffle ? pal.ink : pal.off), shuffle)}
          {icon(t('halo.prev'), prev, <SkipGlyph size={29} dir="back" color={pal.ink} />)}
          <Tap kind="button" radius={PLAY * 0.32} haptic="light" onPress={togglePlay} accessibilityLabel={t(isPlaying ? 'halo.pause' : 'halo.play')} style={[styles.play, { width: PLAY, height: PLAY, borderRadius: PLAY * 0.32, backgroundColor: pal.tile }]}>
            {loading ? <ActivityIndicator color={pal.ink} /> : <PlayPauseGlyph playing={isPlaying} size={28} color={pal.ink} />}
          </Tap>
          {icon(t('halo.next'), next, <SkipGlyph size={29} dir="forward" color={pal.ink} />)}
          {icon(repeat === 'one' ? 'Repeat one' : 'Repeat', cycleRepeat, repeatIcon(repeat, repeat !== 'off' ? pal.ink : pal.off), repeat !== 'off')}
        </View>
      </CloseZone>
      <CloseZone>
        <View collapsable={false} style={{ position: 'absolute', left: SIDE, right: SIDE, top: volTop }}>
          <Volume pal={pal} />
        </View>
      </CloseZone>
      <CloseZone>
        <View collapsable={false} style={[styles.row, { left: SIDE - 12, right: SIDE - 12, top: iconsTop, height: 48 }]}>
          {icon(t(full ? 'player.coverBack' : 'player.openLyrics'), () => !gone && open(!full), lyricsIcon(gone ? pal.track : full ? pal.ink : pal.soft), full)}
          {icon('Like', () => !idle && toggleLike(track.id), <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={25} color={pal.ink} />, isLiked)}
          {icon(t('fx.title'), pickFx, <Ionicons name={fxOn ? 'headset' : 'headset-outline'} size={24} color={pal.ink} />, fxOn)}
          {icon(t('queue.title'), () => setQueueOpen(true), queueIcon(pal.ink))}
        </View>
      </CloseZone>
      <QueueSheet visible={queueOpen} onClose={() => setQueueOpen(false)} />
    </View>
  );
}

// the web build has no Skia; its live filter does the same there. A phone that could not draw the grey cover shows it in colour
const WEB_GREY = process.env.EXPO_OS === 'web' ? ({ filter: 'grayscale(1) contrast(1.16)' } as object) : null;

const styles = StyleSheet.create({
  head: { position: 'absolute', left: 14, right: 14, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  play: { alignItems: 'center', justifyContent: 'center', borderCurve: 'continuous' },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  time: { fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
});
