// Fireplace player (22/12, Tyson's Christmas player for the Cartoon style): outside (Home) is cold, the player is a
// warm room. Built on his own picture of the room; the parts that change are drawn on top of it:
//   cover    hangs on the stone chimney wall, warmed by the fire's light
//   title    carved into the top wooden beam, seen from below (only the groove wall under the letters shows),
//            in capitals; the artist is carved in the middle of the lower beam
//   fire     flames that flicker in the firebox between the back bricks and the logs, with sparks
//   lyrics   the line being sung rises out of the fire as smoke and drifts up into the chimney; a long line is split
//            into two balanced lines
//   time     a milk-white bar lying on the hearth's top face in its perspective, a chocolate-chip cookie as the knob,
//            the time numbers at both ends of the hearth's front
//   buttons  embroidered pillows lying flat on the rug (the room picture carries them; play / pause swaps)
// Opening it from the mini player, a wooden door fills the screen and swings open into the room (Door below).
// The room is laid out on a 390 × 844 stage scaled to cover the screen. Upright only.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StatusBar, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Blur, BlurMask, Canvas, Circle, Group, Path, RadialGradient, Skia, Text as SkText, useFont, vec } from '@shopify/react-native-skia';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/T';
import { Tap } from '../components/Tap';
import { SmartImage } from '../components/Cover';
import { QueueSheet } from '../components/QueueSheet';
import { CloseZone, usePlayerTransition } from '../components/PlayerTransition';
import { useSoundSheet } from '../components/SoundSheet';
import { useScreenSize } from '../components/ScreenSize';
import { getLiveRate } from '../player/fxEngine';
import { playClock, usePlayerPick } from '../player/PlayerProvider';
import { useLyrics } from '../music/lyrics';
import { useT } from '../i18n';

const ROOM = require('../../assets/cartoon/fp-room.jpg');
const LOGS = require('../../assets/cartoon/fp-logs.png');
const PILLOWS_PLAY = require('../../assets/cartoon/fp-btns-play.png');
const PILLOWS_PAUSE = require('../../assets/cartoon/fp-btns-pause.png');
const DOOR = require('../../assets/cartoon/door.jpg');

// ---- the stage (numbers from the approved mock, fireplace/build3.py)
const SW = 390;
const SH = 844;
const FB = { x0: 86.9, y0: 440.1, x1: 293.7, y1: 572.1, fire: 553.9 }; // the firebox; fire = the flames' foot line
const COVER = { x: 139.5, y: 213.9, s: 104 };
const LOGS_AT = { x: 99.67, y: 540.67, w: 181.33, h: 31.67 };
const PILLOWS_AT = { x: 66, y: 640.67, w: 258.67, h: 89 };
// tap areas of the pillows: centre x, centre y, width on screen
const PILLOW = { shuf: [89.3, 660.5, 36.5], prev: [142.4, 660.5, 38.2], play: [195.5, 660.5, 51.2], next: [248.5, 660.5, 38.2], rep: [301.6, 660.5, 36.5], heart: [141.6, 707.8, 39.4], phones: [194.8, 707.8, 39.4], queue: [248.1, 707.8, 39.4] } as const;
const BACK = [[FB.x0 + 16, 30, 62, 0], [FB.x0 + 36, 40, 88, 1.3], [FB.x0 + 58, 36, 104, 0.6], [FB.x0 + 78, 44, 118, 1.9], [FB.x1 - 58, 36, 100, 2.9], [FB.x1 - 36, 40, 90, 2.2], [FB.x1 - 16, 30, 60, 3.1]].map(([x, w, h, p]) => [x, w, h * 0.8, p]);
const FRONT = [[104.4, 30, 30, 0.5], [123.1, 34, 44, 1.7], [145.3, 40, 52, 2.6], [169.9, 42, 64, 3.5], [193.2, 46, 72, 4.4], [217.8, 42, 62, 5.1], [241.2, 40, 50, 0.9], [263.4, 34, 40, 2.2], [280.9, 28, 28, 3.3]];
const FLAME: [string, number][] = [['#E8461F', 1], ['#FF8A25', 0.78], ['#FFC53D', 0.56], ['#FFF0A8', 0.32]];
// the hearth's top face, where the time bar lies: u across (0…1), v from back to front (0…1)
const FACE = (u: number, v: number) => {
  'worklet';
  const yb = 576.82, yf = 588.937;
  const xl = 31.993 + (12.128 - 31.993) * v;
  const xr = 376.119 + (390.725 - 376.119) * v;
  return [xl + (xr - xl) * u, yb + (yf - yb) * v];
};
const FW = 600;
const FD = 130;

// a flame: a teardrop whose tip sways sideways
function tear(b: ReturnType<typeof Skia.PathBuilder.Make>, cx: number, by: number, w: number, h: number, sw: number) {
  'worklet';
  const tx = cx + sw, ty = by - h;
  b.moveTo(cx - w / 2, by);
  b.cubicTo(cx - w * 0.6, by - h * 0.45, tx - w * 0.35, by - h * 0.75, tx, ty);
  b.cubicTo(tx + w * 0.35, by - h * 0.75, cx + w * 0.6, by - h * 0.45, cx + w / 2, by);
  b.quadTo(cx, by + w * 0.35, cx - w / 2, by);
  b.close();
}
// one row of flames at time t: four nested colours (red outside, pale yellow inside) and a soft glow under them
function flames(list: number[][], t: number, base: number) {
  'worklet';
  const P = list.map(([x, w, h, p]) => [x, w, h * (1 + 0.16 * Math.sin(t * 6.3 + p * 2.3) + 0.07 * Math.sin(t * 10.7 + p * 4.1)), 5 * Math.sin(t * 3.1 + p) + 2.2 * Math.sin(t * 7.9 + p * 3)]);
  const glow = Skia.PathBuilder.Make();
  for (const [x, w, h] of P) glow.addOval(Skia.XYWHRect(x - w * 0.95, base - h * 0.35 - h * 0.6, w * 1.9, h * 1.2));
  const layers = FLAME.map(([, k]) => {
    const b = Skia.PathBuilder.Make();
    for (const [x, w, h, sw] of P) tear(b, x + sw * (1 - k) * 0.4, base + (1 - k) * -2, w * (k * 0.85 + 0.15), h * k, sw * k);
    return b.build();
  });
  return { glow: glow.build(), layers };
}
// a rounded strip in the hearth's perspective (the time bar and its parts)
function capL(x0: number, x1: number, yc: number, r: number) {
  'worklet';
  const b = Skia.PathBuilder.Make();
  const n = 10;
  const pts: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / n;
    pts.push([x1 - r + Math.cos(a) * r, yc + Math.sin(a) * r]);
  }
  for (let i = 0; i <= n; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / n;
    pts.push([x0 + r + Math.cos(a) * r, yc + Math.sin(a) * r]);
  }
  pts.forEach(([x, y], i) => {
    const [sx, sy] = FACE(x / FW, y / FD);
    if (i) b.lineTo(sx, sy);
    else b.moveTo(sx, sy);
  });
  b.close();
  return b.build();
}
const TRACK = { x0: 80, x1: 488, yc: FD * 0.5, r: 30 };

function useNow(active: boolean, duration: number) {
  const [p, setP] = useState({ t: 0, d: duration });
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const now = playClock.at ? playClock.t + (playClock.playing ? ((Date.now() - playClock.at) / 1000) * getLiveRate() : 0) : 0;
      setP({ t: now, d: duration });
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [active, duration]);
  return p;
}
const clock = (s: number) => {
  const v = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
};

export function FireplaceNowPlaying({ onClose }: { onClose: () => void }) {
  const t = useT();
  const win = useScreenSize();
  const reduced = useReducedMotion();
  const stage = usePlayerTransition();
  const pickFx = useSoundSheet();
  const { track, isPlaying, duration, togglePlay, next, prev, toggleShuffle, cycleRepeat, liked, toggleLike } = usePlayerPick(
    'track', 'isPlaying', 'duration', 'togglePlay', 'next', 'prev', 'toggleShuffle', 'cycleRepeat', 'liked', 'toggleLike'
  );
  const idle = track.id === 'none';
  const title = (idle ? t('np.idleTitle') : track.title).toLocaleUpperCase();
  const artist = idle ? t('np.idleArtist') : track.artist;
  const isLiked = liked.has(track.id);
  const [queueOpen, setQueueOpen] = useState(false);
  const lyr = useLyrics(track, stage.active, duration);

  // ---- the stage scaled to cover the screen
  const W = win.width;
  const H = win.height;
  const k = Math.max(W / SW, H / SH);
  const ox = (W - SW * k) / 2;
  const oy = (H - SH * k) / 2;
  const at = (x: number, y: number, w: number, h: number) => ({ position: 'absolute' as const, left: ox + x * k, top: oy + y * k, width: w * k, height: h * k });
  const stageTf = useMemo(() => [{ translateX: ox }, { translateY: oy }, { scale: k }], [ox, oy, k]);

  // ---- one clock for the fire
  const time = useSharedValue(0);
  const frame = useFrameCallback((info) => {
    'worklet';
    time.value = (time.value + Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000)) % 1000;
  }, false);
  const running = stage.active && !stage.moving && !reduced;
  useEffect(() => {
    frame.setActive(running);
  }, [running, frame]);
  const back = useDerivedValue(() => flames(BACK, time.value, FB.fire + 8));
  const front = useDerivedValue(() => flames(FRONT, time.value + 0.4, FB.fire + 12));
  const backGlow = useDerivedValue(() => back.value.glow);
  const frontGlow = useDerivedValue(() => front.value.glow);
  const b0 = useDerivedValue(() => back.value.layers[0]);
  const b1 = useDerivedValue(() => back.value.layers[1]);
  const b2 = useDerivedValue(() => back.value.layers[2]);
  const b3 = useDerivedValue(() => back.value.layers[3]);
  const f0 = useDerivedValue(() => front.value.layers[0]);
  const f1 = useDerivedValue(() => front.value.layers[1]);
  const f2 = useDerivedValue(() => front.value.layers[2]);
  const f3 = useDerivedValue(() => front.value.layers[3]);
  const bl = [b0, b1, b2, b3];
  const fl = [f0, f1, f2, f3];
  const sparks = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    const tt = time.value;
    for (let i = 0; i < 10; i++) {
      const s = 0.5 + ((i * 37) % 10) / 12, o = i * 0.7;
      const u = ((tt * s + o) % 2) / 2;
      b.addCircle(FB.x0 + 20 + ((i * 53) % 110) + 8 * Math.sin(tt * 4 + i), FB.fire - u * 120, 1.6 * (1 - u) + 0.3);
    }
    return b.build();
  });
  const glowOp = useDerivedValue(() => 0.85 + 0.15 * Math.sin(time.value * 6.1) + 0.06 * Math.sin(time.value * 13.7));
  const candleOp = useDerivedValue(() => 0.32 + 0.14 * Math.sin(time.value * 9 + 84));
  const coverGlow = useAnimatedStyle(() => ({ opacity: 0.08 + 0.05 * Math.sin(time.value * 6.1) }));

  // ---- fonts: the hand face for the title and the smoke lyrics, Nunito Black for the artist
  const hand26 = useFont(require('../../assets/fonts/ZyxHand.ttf'), 26);
  const hand18 = useFont(require('../../assets/fonts/ZyxHand.ttf'), 18);
  const toon12 = useFont(require('../../assets/fonts/ZyxToon-Black.ttf'), 12);
  const titleFit = useMemo(() => {
    if (!hand26) return null;
    const w = hand26.getTextWidth(title) + title.length; // + the 1 pt letter spacing of the mock
    const s = Math.min(1, 330 / Math.max(1, w));
    return { s, x: SW / 2 - (w * s) / 2 };
  }, [hand26, title]);
  const artistX = useMemo(() => (toon12 ? SW / 2 - toon12.getTextWidth(artist) / 2 : 0), [toon12, artist]);

  // ---- the time bar on the hearth
  const pos = useNow(stage.active, duration);
  const p = pos.d > 0 ? Math.min(1, Math.max(0, pos.t / pos.d)) : 0;
  const bar = useMemo(() => {
    const { x0, x1, yc, r } = TRACK;
    const xp = x0 + (x1 - x0) * p;
    const xe = Math.max(x0 + 2 * r, xp + r * 0.6);
    const [kx, ky] = FACE(xe / FW - (r * 0.6) / FW, yc / FD);
    const cookie = Skia.PathBuilder.Make();
    const edge = Skia.PathBuilder.Make();
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, j = 1 + 0.07 * Math.sin(a * 5 + 1) + 0.04 * Math.sin(a * 9);
      const x = kx + Math.cos(a) * 12 * j, y = ky - 2.5 + Math.sin(a) * 6.6 * j;
      if (i) {
        cookie.lineTo(x, y);
        edge.lineTo(x, y + 2.6);
      } else {
        cookie.moveTo(x, y);
        edge.moveTo(x, y + 2.6);
      }
    }
    cookie.close();
    edge.close();
    return {
      halo: capL(x0 - 5, x1 + 5, yc, r + 5),
      groove: capL(x0, x1, yc, r),
      inner: capL(x0 + 3, x1 - 3, yc + 6, r - 6),
      fillEdge: capL(x0 + 2, xe, yc + 3, r - 3),
      fill: capL(x0 + 2, xe, yc + 1, r - 4),
      shine: capL(x0 + 10, xe - 8, yc - 4, r - 14),
      cookie: cookie.build(),
      cookieEdge: edge.build(),
      kx,
      ky: ky - 2.5,
    };
  }, [p]);

  // ---- the smoke lyric: the line being sung rises out of the fire and drifts into the chimney
  const lines = lyr.status === 'done' && lyr.lyrics?.synced ? lyr.lyrics.lines : null;
  const [shown, setShown] = useState<{ i: number; d: number }>({ i: -1, d: 4.2 });
  useEffect(() => {
    if (!lines || !stage.active) return;
    const tick = () => {
      const now = playClock.at ? playClock.t + (playClock.playing ? ((Date.now() - playClock.at) / 1000) * getLiveRate() : 0) : 0;
      let i = -1;
      for (let j = 0; j < lines.length; j++) {
        const lt = lines[j].t;
        if (lt != null && lt <= now + 0.15) i = j;
        else if (lt != null) break;
      }
      setShown((s) => {
        if (s.i === i) return s;
        const t0 = i >= 0 ? lines[i].t ?? 0 : 0;
        const t1 = i + 1 < lines.length ? lines[i + 1].t ?? t0 + 4.2 : t0 + 4.2;
        return { i, d: Math.min(7, Math.max(2.4, t1 - t0)) };
      });
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [lines, stage.active]);
  const sung = lines && shown.i >= 0 ? (lines[shown.i]?.text ?? '').trim() : '';
  const LW = FB.x1 - FB.x0 - 22;
  const LCX = (FB.x0 + FB.x1) / 2;
  const smokeLines = useMemo(() => {
    if (!hand18 || !sung) return null;
    const tw = (s: string) => hand18.getTextWidth(s) + s.length * 0.4;
    let ls = [sung];
    if (tw(sung) > LW) {
      const w = sung.split(/\s+/);
      let best: [number, string, string] | null = null;
      for (let j = 1; j < w.length; j++) {
        const a = w.slice(0, j).join(' '), b = w.slice(j).join(' ');
        const m = Math.max(tw(a), tw(b));
        if (!best || m < best[0]) best = [m, a, b];
      }
      if (best) ls = [best[1], best[2]];
    }
    const wid = Math.max(...ls.map(tw));
    const fs = wid > LW ? LW / wid : 1;
    return { ls: ls.map((s) => ({ s, w: tw(s) })), fs };
  }, [hand18, sung, LW]);
  const rise = useSharedValue(1);
  useEffect(() => {
    rise.value = 0;
    rise.value = withTiming(1, { duration: shown.d * 1000, easing: Easing.linear });
  }, [shown.i, shown.d]); // eslint-disable-line react-hooks/exhaustive-deps
  const YBOT = FB.y1 - 40, YHOLD = FB.y0 + (FB.y1 - FB.y0) * 0.34, YTOP = FB.y0 - 26;
  const smoke = useDerivedValue(() => {
    const u = rise.value;
    const sm = (a: number, b: number, x: number) => {
      const v = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return v * v * (3 - 2 * v);
    };
    const a = sm(0, 0.26, u), b = sm(0.72, 1, u);
    return { y: YBOT + (YHOLD - YBOT) * a + (YTOP - YHOLD) * b, op: Math.min(a * 1.2, 1) * (1 - b * 0.95), blur: 2.4 * (1 - a) + 0.55 + 2.8 * b, sx: 1 + 0.18 * b };
  });
  const smokeTf = useDerivedValue(() => [{ translateX: LCX }, { translateY: smoke.value.y }, { scaleX: smoke.value.sx }, { skewX: Math.sin(time.value * 1.1) * 0.05 }, { scale: smokeLines?.fs ?? 1 }]);
  const smokeOp = useDerivedValue(() => smoke.value.op);
  const smokeBlur = useDerivedValue(() => smoke.value.blur);
  const hazeOp = useDerivedValue(() => smoke.value.op * 0.5);
  const hazeY = useDerivedValue(() => smoke.value.y - 6);
  const firebox = useMemo(() => Skia.XYWHRect(FB.x0 + 6, FB.y0 - 40, FB.x1 - FB.x0 - 12, FB.y1 - FB.y0 + 40), []);
  const fireClip = useMemo(() => Skia.XYWHRect(FB.x0, FB.y0, FB.x1 - FB.x0, FB.y1 - FB.y0), []);

  // ---- the pillows: a short squash on the one pressed
  const btn = (key: keyof typeof PILLOW, label: string, onPress: () => void, selected?: boolean) => {
    const [cx, cy, w] = PILLOW[key];
    const h = w * 0.86;
    return <Tap key={key} kind="button" radius={12} haptic="light" onPress={onPress} accessibilityLabel={label} accessibilityState={selected == null ? undefined : { selected }} style={at(cx - w / 2, cy - h / 2, w, h)} />;
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#2A1420' }}>
      <StatusBar barStyle="light-content" />
      <Image source={ROOM} style={at(0, 0, SW, SH)} />
      {/* the cover on the chimney wall, warmed by the fire */}
      <View style={[at(COVER.x, COVER.y, COVER.s, COVER.s), { borderRadius: 8 * k, overflow: 'hidden', backgroundColor: track.color ?? '#233A63' }]}>
        {track.thumb ? <SmartImage url={track.thumb} size={Math.round(COVER.s * k * 3)} style={StyleSheet.absoluteFill} /> : null}
        <LinearGradient colors={['rgba(20,8,24,0.45)', 'rgba(20,8,24,0)', 'rgba(255,154,80,0.12)']} locations={[0, 0.25, 1]} style={StyleSheet.absoluteFill} />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#FF9A50' }, coverGlow]} />
      </View>

      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Group transform={stageTf}>
          {/* the title carved into the top beam: the lit lip under the groove, the groove wall, then its floor */}
          {hand26 && titleFit ? (
            <Group transform={[{ translateX: titleFit.x }, { translateY: 94 }, { scale: titleFit.s }]}>
              <SkText x={0} y={1.3} text={title} font={hand26} color="#C47A78" opacity={0.75} />
              <SkText x={0} y={0} text={title} font={hand26} color="#1C050C" />
              <SkText x={0} y={0} text={title} font={hand26} color="#1C050C" style="stroke" strokeWidth={1.2} strokeJoin="round" />
              <SkText x={0} y={-1.1} text={title} font={hand26} color="#3D1322" />
            </Group>
          ) : null}
          {toon12 ? (
            <Group transform={[{ translateX: artistX }, { translateY: 145.4 }]}>
              <SkText x={0} y={0.9} text={artist} font={toon12} color="#C47A78" opacity={0.7} />
              <SkText x={0} y={0} text={artist} font={toon12} color="#1C050C" />
              <SkText x={0} y={-0.7} text={artist} font={toon12} color="#3D1322" />
            </Group>
          ) : null}
          {/* the fire, between the back bricks and the logs */}
          <Group clip={fireClip}>
            <Group blendMode="screen" opacity={0.8}>
              <Path path={backGlow} color="#FF7A22" opacity={0.5}>
                <BlurMask blur={7} style="normal" />
              </Path>
            </Group>
            {FLAME.map(([c], i) => (
              <Path key={`b${i}`} path={bl[i]} color={c} />
            ))}
            <Group blendMode="screen" opacity={0.9}>
              <Path path={frontGlow} color="#FF7A22" opacity={0.5}>
                <BlurMask blur={7} style="normal" />
              </Path>
            </Group>
            {FLAME.map(([c], i) => (
              <Path key={`f${i}`} path={fl[i]} color={c} />
            ))}
          </Group>
        </Group>
      </Canvas>
      <Image source={LOGS} style={at(LOGS_AT.x, LOGS_AT.y, LOGS_AT.w, LOGS_AT.h)} />
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Group transform={stageTf}>
          <Group clip={fireClip}>
            <Path path={sparks} color="#FFE08A" />
          </Group>
          {/* the lyric as smoke */}
          {smokeLines && hand18 ? (
            <Group clip={firebox}>
              <Group opacity={hazeOp}>
                <Circle cx={LCX} cy={hazeY} r={60} color="#1A0C08" transform={[{ scaleY: 0.3 }]} origin={vec(LCX, 0)}>
                  <BlurMask blur={7} style="normal" />
                </Circle>
              </Group>
              <Group transform={smokeTf} opacity={smokeOp}>
                {smokeLines.ls.map((l, j) => {
                  const dy = (j - (smokeLines.ls.length - 1) / 2) * 23 + 6;
                  return (
                    <Group key={`${shown.i}-${j}`}>
                      <SkText x={-l.w / 2} y={dy} text={l.s} font={hand18} color="#EFE3D8" opacity={0.55} style="stroke" strokeWidth={5} strokeJoin="round">
                        <Blur blur={7} />
                      </SkText>
                      <SkText x={-l.w / 2} y={dy} text={l.s} font={hand18} color="#F6EEE6">
                        <Blur blur={smokeBlur} />
                      </SkText>
                    </Group>
                  );
                })}
              </Group>
            </Group>
          ) : null}
          {/* the fire's light over the room, and the candles */}
          <Group blendMode="screen" opacity={glowOp}>
            <Circle cx={195} cy={528.8} r={380}>
              <RadialGradient c={vec(195, 528.8)} r={380} colors={['rgba(255,179,92,0.4)', 'rgba(255,138,61,0.1)', 'rgba(255,138,61,0)']} positions={[0, 0.5, 1]} />
            </Circle>
          </Group>
          <Group blendMode="screen" opacity={candleOp}>
            <Circle cx={84.2} cy={314.6} r={16} color="#FFD36B" />
            <Circle cx={78.7} cy={331.9} r={12} color="#FFD36B" />
          </Group>
          {/* the time bar on the hearth: milk white, a cookie as the knob */}
          <Path path={bar.halo} color="#7A3418" opacity={0.35} />
          <Path path={bar.groove} color="#2E120C" opacity={0.8} />
          <Path path={bar.inner} color="#1E0A06" opacity={0.45} />
          <Path path={bar.fillEdge} color="#EADFCD" />
          <Path path={bar.fill} color="#FFFAF0" />
          <Path path={bar.shine} color="#FFFFFF" opacity={0.8} />
          <Circle cx={bar.kx} cy={bar.ky + 4.5} r={13} color="#2A0C08" opacity={0.35} transform={[{ scaleY: 0.35 }]} origin={vec(bar.kx, bar.ky + 4.5)} />
          <Path path={bar.cookieEdge} color="#9A5A24" />
          <Path path={bar.cookie} color="#D99A4E" />
          {[[-6, -1, 1.7], [1, -3, 1.5], [5, 1, 1.8], [-1, 2.5, 1.4], [7.5, -2.5, 1.2], [-8, 2, 1.1], [2, 0, 1]].map(([dx, dy, r], i) => (
            <Circle key={i} cx={bar.kx + dx} cy={bar.ky + dy} r={r} color="#4A2414" />
          ))}
        </Group>
      </Canvas>

      {/* the time at both ends of the hearth's front */}
      {([[83.4, clock(pos.t)], [303.1, clock(pos.d)]] as const).map(([x, s]) => (
        <Text key={x} style={[styles.time, { left: ox + (x - 30) * k, top: oy + 588 * k, width: 60 * k, fontSize: 10 * k }]}>{s}</Text>
      ))}

      {/* the pillows on the rug (drawn in the room's perspective; the play pillow shows play or pause) */}
      <Image source={isPlaying ? PILLOWS_PAUSE : PILLOWS_PLAY} style={at(PILLOWS_AT.x, PILLOWS_AT.y, PILLOWS_AT.w, PILLOWS_AT.h)} />
      {btn('shuf', 'Shuffle', toggleShuffle)}
      {btn('prev', 'Previous', prev)}
      {btn('play', isPlaying ? 'Pause' : 'Play', togglePlay)}
      {btn('next', 'Next', next)}
      {btn('rep', 'Repeat', cycleRepeat)}
      {btn('heart', 'Like', () => !idle && toggleLike(track.id), isLiked)}
      {btn('phones', t('fx.title'), pickFx)}
      {btn('queue', t('queue.title'), () => setQueueOpen(true))}

      {/* pull down over the room to close; the chevron closes too */}
      <CloseZone>
        <View collapsable={false} accessible accessibilityRole="header" accessibilityLabel={`${track.title} — ${artist}`} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: oy + 430 * k }} />
      </CloseZone>
      <Tap kind="button" radius={14} haptic="light" onPress={onClose} accessibilityLabel={t('common.close')} style={[at(22, 50, 40, 40), { borderRadius: 14 * k, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' }]}>
        <Ionicons name="chevron-down" size={22 * k} color="#FFFFFF" />
      </Tap>
      <QueueSheet visible={queueOpen} onClose={() => setQueueOpen(false)} />
      <Door play={stage.active} reduced={!!reduced} />
    </View>
  );
}

// The way in: a wooden door fills the screen, then swings inward past 100° until it has left the screen, while the
// room behind it brightens. Plays once each time the player opens (not with Reduce Motion)
function Door({ play, reduced }: { play: boolean; reduced: boolean }) {
  const open = useSharedValue(reduced ? 1 : 0);
  const [gone, setGone] = useState(reduced);
  const was = useRef(false);
  useEffect(() => {
    if (play && !was.current && !reduced) {
      setGone(false);
      open.value = 0;
      // it waits for the mini player to finish growing into the door, then swings
      open.value = withDelay(380, withTiming(1, { duration: 1100, easing: Easing.bezier(0.65, 0, 0.35, 1) }));
      const id = setTimeout(() => setGone(true), 1600);
      was.current = play;
      return () => clearTimeout(id);
    }
    was.current = play;
  }, [play, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  const door = useAnimatedStyle(() => ({ transform: [{ perspective: 760 }, { rotateY: `${118 * open.value}deg` }] }));
  const shade = useAnimatedStyle(() => ({ opacity: 0.55 * open.value }));
  const dim = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - open.value) }));
  if (gone) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#0B0610' }, dim]} />
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: 'left center' }, door]}>
        <Image source={DOOR} resizeMode="cover" style={StyleSheet.absoluteFill} />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#1A0703' }, shade]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  time: { position: 'absolute', textAlign: 'center', color: '#5A1E12', fontWeight: '800', textShadowColor: 'rgba(255,210,168,0.55)', textShadowOffset: { width: 0, height: 1.1 }, textShadowRadius: 0 },
});
