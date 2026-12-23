// Audio mode as a tape deck (23/12, Tyson's approved mock "ZYX sound sheet"; same layout in every style, colours and
// shapes in look.ts). From the top: header, the display with a ruler under it, four press-down keys that change the
// sound, and two buttons for what is a matter of time: Crossfade and Sleep (23/12, layout A of his mocks).
//   - The display shows the page of the key pressed last. All pages are equally high, so the sheet never changes size.
//   - Concert hall and Underwater are heard alone: 8D, the other one, EQ and Speed are locked while one is on, and come
//     back as they were when it is turned off.
//   - Crossfade and Sleep show and hide their page and always say where they stand. Their scale takes the place of the
//     speed ruler, so there is one ruler at a time. With such a page up, pressing a key that is already on only goes
//     back to its page; the next press turns it off.
// Motion runs on the UI thread and only while its page is up; closing the sheet unmounts everything.
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../T';
import { Tap } from '../Tap';
import { hapticTick } from '../haptics';
import { SnowCap } from '../kit/ToonSnow';
import { liveSleepTimer, sleepLeftMinutes } from '../sleepTimerSheet';
import { useT } from '../../i18n';
import { useTheme } from '../../theme/ThemeProvider';
import { EASE_OUT as EASE } from '../../theme/motion';
import { WATER_DEFAULT, resetHall, setDepth, setEqKind, setEqOn, setFxMode, setFxSpeed, useDepth, useEq, useFxMode, useFxSpeed, type EqKind, type FxSpeed } from '../../player/fxEngine';
import { cancelSleepTimer, sleepMinutes, useSleepTimer } from '../../player/sleepTimer';
import { FADE_MAX, FADE_STEP, setCrossfade, useCrossfade } from '../../player/crossfade';
import { OutputChip } from './OutputChip';
import { Scale, type ScaleSpec } from './Scale';
import { Sea } from './Sea';
import { EightPage, EqPage, FadePage, FOOT_H, HallPage, PAGE_H, SleepValue, SleepOff, SleepPage, TapePage, TapeTime, Word } from './pages';
import { deckLook, type DeckLook } from './look';

const STOPS: FxSpeed[] = ['slowed', 'normal', 'spedUp', 'nightcore'];
const TOP_H = 44;
const SCREEN_H = TOP_H + PAGE_H + FOOT_H;
const FADE: Omit<ScaleSpec, 'zero'> = { max: FADE_MAX, step: FADE_STEP, unit: 48, tick: 0.25, mid: 0.5, big: 1, glide: 0.05 };
const SLEEP: Omit<ScaleSpec, 'zero'> = { max: 600, step: 1, unit: 8, tick: 1, mid: 5, big: 15, glide: 0.25 };
let eightBefore = false; // 8D was on when Hall / Underwater took over: it comes back after

export function DeckSheet({ onClosed }: { onClosed: () => void }) {
  const t = useT();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { width: winW, height: winH } = useWindowDimensions();
  const mode = useFxMode();
  const speed = useFxSpeed();
  const eq = useEq();
  const sleep = liveSleepTimer(useSleepTimer());
  const fade = useCrossfade();
  const [side, setSide] = useState<'fade' | 'sleep' | null>(null); // the page of a button is up
  const [live, setLive] = useState<number | null>(null); // what is under the needle while its scale is pulled
  const sleepMin = sleep.kind === 'at' ? sleepLeftMinutes(sleep) : 0;
  // the scale follows the timer down while its page is up
  const [, tick] = useState(0);
  const counting = side === 'sleep' && sleep.kind === 'at';
  useEffect(() => {
    if (!counting) return;
    const id = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(id);
  }, [counting]);
  const fadePos = useSharedValue(fade);
  const sleepPos = useSharedValue(sleepMin);
  const look = useMemo(() => deckLook(theme.colors, theme.style), [theme]);

  // ---- open, drag down, close
  const enter = useSharedValue(reduced ? 1 : 0);
  const drag = useSharedValue(0);
  const out = useSharedValue(0); // 0 → 1 while closing
  const scrim = useSharedValue(0);
  useEffect(() => {
    scrim.value = withTiming(1, { duration: 220 });
    if (!reduced) enter.value = withTiming(1, { duration: 420, easing: EASE });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => {
    scrim.value = withTiming(0, { duration: 240 });
    out.value = withTiming(1, { duration: reduced ? 120 : 320, easing: EASE }, (done) => {
      if (done) scheduleOnRN(onClosed);
    });
  };
  const pan = usePanGesture({
    activeOffsetY: 8,
    failOffsetX: [-20, 20],
    onUpdate: (e) => {
      'worklet';
      drag.value = e.translationY > 0 ? e.translationY : e.translationY * 0.2; // pulled up: resists
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.translationY > 180 || e.velocityY > 900) scheduleOnRN(close);
      else drag.value = withSpring(0, { duration: 400, dampingRatio: 0.8, velocity: e.velocityY });
    },
  });
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value * Math.max(0, 1 - drag.value / 500) }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - enter.value) * winH + drag.value + out.value * winH }] }));

  // ---- the keys
  const hall = mode === 'hall';
  const sea = mode === 'water';
  const alone = hall || sea;
  const eight = mode === '8d';
  const eqOn = eq.on && !alone;
  const show = (s: typeof side) => {
    setLive(null);
    setSide(s);
  };
  const press = (on: boolean, flip: () => void) => () => {
    show(null);
    if (side && on) return; // only back to its page
    flip();
  };
  const solo = (m: 'hall' | 'water') => () => {
    if (mode === m) return setFxMode(eightBefore ? '8d' : 'off');
    eightBefore = eight;
    setFxMode(m);
  };
  const keys = [
    { id: '8d', name: t('am.8d'), label: t('deck.k8d'), on: eight, off: alone, run: press(eight, () => setFxMode(eight ? 'off' : '8d')) },
    { id: 'hall', name: t('am.hall'), label: t('deck.kHall'), on: hall, off: sea, run: press(hall, solo('hall')) },
    { id: 'water', name: t('deck.water'), label: t('deck.kWater'), on: sea, off: hall, run: press(sea, solo('water')) },
    { id: 'eq', name: t('eq.title'), label: t('deck.kEq'), on: eqOn, off: alone, run: press(eqOn, () => setEqOn(!eq.on)) },
  ];
  // ---- sizes. Landscape: the display on the left, ruler and keys on the right
  const wide = winW > winH;
  const short = !wide && winH - insets.top - insets.bottom < 660; // small phones: lower keys, so nothing has to scroll
  const edge = Number(look.sheet.borderWidth) || 0;
  const sheetW = Math.min(winW - insets.left - insets.right - 24, wide ? 760 : 460);
  const inner = sheetW - 2 * edge - 40;
  const screenW = Math.round(wide ? inner * 0.52 : inner);
  const w = screenW - 2 * (Number(look.screen.borderWidth) || 0);

  const page = side ?? (sea ? 'sea' : hall ? 'hall' : eqOn ? 'eq' : eight ? '8d' : 'tape');
  const title = { fade: t('deck.fade'), sleep: t('sleep.title'), sea: t('deck.water'), hall: t('am.hall'), eq: eight ? `${t('eq.title')}, 8D` : t('eq.title'), '8d': t('am.8d'), tape: t('am.normal') }[page];
  const wet = page === 'sea';
  const wetInk = look.sea.foam;

  const screen = (
    <View style={{ height: SCREEN_H }}>
      {wet && <Sea look={look} w={w} h={SCREEN_H} label={t('deck.water')} />}
      <View pointerEvents="box-none" style={styles.top}>
        <Text numberOfLines={1} accessibilityLiveRegion="polite" style={{ color: look.on, fontSize: 15, fontWeight: look.bold, flexShrink: 1 }}>{title}</Text>
        {page === 'tape' && <TapeTime look={look} />}
        {page === 'sleep' && sleep.kind !== 'off' && <SleepOff look={look} />}
        {page === 'eq' && (
          <View style={{ flexDirection: 'row', gap: 18 }}>
            {(['simple', 'advanced'] as EqKind[]).map((k) => (
              <Word key={k} look={look} label={t(`eq.${k}` as const)} on={eq.kind === k} onPress={() => setEqKind(k)} />
            ))}
          </View>
        )}
        {wet && <Depth look={look} />}
      </View>
      {page === 'tape' && <TapePage look={look} w={w} />}
      {page === 'eq' && <EqPage look={look} w={w} />}
      {page === 'hall' && <HallPage look={look} w={w} />}
      {page === '8d' && <EightPage look={look} w={w} />}
      {page === 'sleep' && <SleepPage look={look} sleep={sleep} live={live} />}
      {page === 'fade' && <FadePage look={look} w={w} sec={live ?? fade} pos={fadePos} waits={mode !== 'off' || eq.on || speed !== 'normal'} />}
      {(wet || page === 'hall') && (
        <View pointerEvents="box-none" style={styles.bottom}>
          <Text style={{ color: wet ? wetInk : look.soft, fontSize: 12, flexShrink: 1 }}>{t('deck.alone')}</Text>
          <Word look={wet ? { ...look, on: wetInk } : look} label={t('deck.reset')} onPress={() => (wet ? setDepth(WATER_DEFAULT) : resetHall())} />
        </View>
      )}
    </View>
  );
  const rulerW = wide ? inner - screenW - 16 : w;
  const ruler =
    side === 'fade' ? (
      <Scale key="fade" look={look} w={rulerW} spec={{ ...FADE, zero: t('am.off') }} value={fade} pos={fadePos} label={t('deck.fade')} text={fade ? t('deck.sec', { n: fade }) : t('am.off')} onLive={setLive} onPick={setCrossfade} />
    ) : side === 'sleep' ? (
      // stops at the end of the song: the minutes are not in use, pulling the scale brings them back
      <Scale key="sleep" look={look} w={rulerW} spec={{ ...SLEEP, zero: t('am.off') }} value={sleepMin} pos={sleepPos} faded={sleep.kind === 'endOfTrack' && live == null} label={t('sleep.title')} text={sleepMin ? t('sleep.chipMin', { n: sleepMin }) : t('am.off')} onLive={setLive} onPick={(n) => (n ? sleepMinutes(n) : cancelSleepTimer())} />
    ) : (
      <Ruler look={look} w={rulerW} speed={speed} locked={alone} />
    );
  const tray = (
    <View>
      <View style={[styles.keys, look.tray]}>
        {keys.map((k, i) => (
          <DeckKey key={k.id} look={look} short={short} i={i} n={keys.length} on={k.on} lit={k.on} locked={k.off} name={k.name} onPress={k.run}>
            {(style) => (
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={style}>
                {k.label}
              </Text>
            )}
          </DeckKey>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: look.id === 'cartoon' || look.id === 'pop' ? 14 : 10 }}>
        <SideButton look={look} short={short} on={side === 'fade'} name={t('deck.fade')} onPress={() => show(side === 'fade' ? null : 'fade')}>
          {(style) => <Text numberOfLines={1} style={[style, { fontVariant: ['tabular-nums'] }]}>{fade ? t('deck.sec', { n: fade }) : t('am.off')}</Text>}
        </SideButton>
        <SideButton look={look} short={short} on={side === 'sleep'} name={t('deck.sleep')} onPress={() => show(side === 'sleep' ? null : 'sleep')}>
          {(style) => <SleepValue sleep={sleep} style={style} />}
        </SideButton>
      </View>
    </View>
  );
  const box = [look.screen, { backgroundColor: look.screenBg }];

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.4)' }, scrimStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('common.close')} />
      </Animated.View>
      <Animated.View accessibilityViewIsModal style={[styles.sheet, look.sheet, { width: sheetW, left: (winW - sheetW) / 2, bottom: insets.bottom + 12, maxHeight: winH - insets.top - insets.bottom - 24 }, slide]}>
        <GestureDetector gesture={pan}>
          <View collapsable={false} style={{ paddingHorizontal: 20 }}>
            <View style={{ height: wide ? 14 : 22, alignItems: 'center', justifyContent: 'center' }}>
              {/* Cartoon: the snow lies on this edge, a handle would stick out of it */}
              {look.id !== 'cartoon' && <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: look.ink, opacity: 0.3 }} />}
            </View>
            <View style={[styles.head, wide && { height: 38 }]}>
              <Text accessibilityRole="header" style={{ color: look.ink, fontSize: 20, fontWeight: look.bold, flexShrink: 1 }}>{t('fx.title')}</Text>
              <OutputChip look={look} />
            </View>
          </View>
        </GestureDetector>
        <ScrollView bounces={false} alwaysBounceVertical={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: wide ? 0 : 4, paddingBottom: wide || short ? 14 : 22 }}>
          {wide ? (
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <View style={[box, { width: screenW }]}>
                <View style={{ overflow: 'hidden', borderRadius: Math.max(0, Number(look.screen.borderRadius) - edge) }}>{screen}</View>
              </View>
              <View style={{ flex: 1, justifyContent: 'space-between' }}>
                <View style={box}>
                  <View style={{ overflow: 'hidden', borderRadius: Math.max(0, Number(look.screen.borderRadius) - edge) }}>{ruler}</View>
                </View>
                {tray}
              </View>
            </View>
          ) : (
            <>
              <View style={box}>
                <View style={{ overflow: 'hidden', borderRadius: Math.max(0, Number(look.screen.borderRadius) - edge) }}>
                  {screen}
                  <View style={{ borderTopWidth: 1, borderTopColor: look.grid }}>{ruler}</View>
                </View>
              </View>
              <View style={{ height: 16 }} />
              {tray}
            </>
          )}
        </ScrollView>
        {look.id === 'cartoon' && <SnowCap width={sheetW} depth={1.2} seed={777} />}
      </Animated.View>
    </GestureHandlerRootView>
  );
}

function Depth({ look }: { look: DeckLook }) {
  const t = useT();
  const depth = useDepth();
  return <Text style={{ color: look.on, fontSize: 14, fontWeight: look.bold, fontVariant: ['tabular-nums'] }}>{t('deck.deep', { n: Math.round(depth * 100) })}</Text>;
}

// The speed ruler: tap a name, or drag the needle; the speed changes when the finger lets go
function Ruler({ look, w, speed, locked }: { look: DeckLook; w: number; speed: FxSpeed; locked: boolean }) {
  const t = useT();
  const reduced = useReducedMotion();
  const index = Math.max(0, STOPS.indexOf(speed));
  const col = w / STOPS.length;
  const x = useSharedValue((index + 0.5) * col);
  const near = useSharedValue(index);
  useEffect(() => {
    near.value = index;
    x.value = withTiming((index + 0.5) * col, { duration: reduced ? 0 : 240, easing: EASE });
  }, [index, col]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (i: number) => {
    if (STOPS[i] !== speed) setFxSpeed(STOPS[i]);
  };
  const pan = usePanGesture({
    enabled: !locked,
    activeOffsetX: [-6, 6],
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      'worklet';
      x.value = Math.max(col / 2, Math.min(w - col / 2, e.x));
      const i = Math.round(x.value / col - 0.5);
      if (i !== near.value) scheduleOnRN(hapticTick);
      near.value = i;
    },
    onDeactivate: () => {
      'worklet';
      x.value = withTiming((near.value + 0.5) * col, { duration: 180, easing: EASE });
      scheduleOnRN(pick, near.value);
    },
  });
  const needle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value - 1.5 }] }));
  const [small, big] = useMemo(() => {
    let a = '';
    let b = '';
    for (let i = 1; i < 40; i++) {
      const at = ((w * i) / 40).toFixed(1);
      if ((i - 5) % 10) a += `M${at} 0V8`;
      else b += `M${at} 0V16`;
    }
    return [a, b];
  }, [w]);
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={{ paddingTop: 10, opacity: locked ? 0.38 : 1 }} accessibilityLabel={t('am.speed')}>
        <Svg width={w} height={16}>
          <Path d={small} stroke={look.tick} strokeWidth={1.5} />
          <Path d={big} stroke={look.tickBig} strokeWidth={1.5} />
        </Svg>
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: 3, height: 30, borderRadius: 2, backgroundColor: look.needle }, needle]} />
        <View style={{ flexDirection: 'row' }}>
          {STOPS.map((s, i) => (
            <Tap key={s} kind="row" radius={10} haptic="select" disabled={locked} onPress={() => pick(i)} accessibilityLabel={t(`fx.speed.${s}` as 'fx.speed.normal')} accessibilityState={{ selected: i === index, disabled: locked }} style={{ width: col, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text numberOfLines={1} style={{ color: i === index ? look.on : look.soft, fontSize: 13, fontWeight: look.bold }}>{t(`fx.speed.${s}` as 'fx.speed.normal')}</Text>
            </Tap>
          ))}
        </View>
      </View>
    </GestureDetector>
  );
}

type LabelStyle = React.ComponentProps<typeof Text>['style'];
function DeckKey({ look, short, i, n, on, lit, locked, name, onPress, children }: { look: DeckLook; short: boolean; i: number; n: number; on: boolean; lit: boolean; locked: boolean; name: string; onPress: () => void; children: (style: LabelStyle) => React.ReactNode }) {
  const [down, setDown] = useState(false);
  const sunk = on || down;
  const st = look.key(on, i, n);
  const pressed = down && !on ? look.key(true, i, n) : null; // a key goes down under the finger, before it changes
  const face = look.keyFace?.(sunk);
  const corners = { borderRadius: st.borderRadius, borderTopLeftRadius: st.borderTopLeftRadius, borderBottomLeftRadius: st.borderBottomLeftRadius, borderTopRightRadius: st.borderTopRightRadius, borderBottomRightRadius: st.borderBottomRightRadius };
  return (
    <Pressable
      style={{ flex: 1 }}
      disabled={locked}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      onPress={() => {
        hapticTick();
        onPress();
      }}
      accessibilityRole="switch"
      accessibilityLabel={name}
      accessibilityState={{ checked: on, disabled: locked }}
    >
      <Animated.View style={[styles.key, st, short && { height: 66, paddingTop: 10, paddingBottom: 9 }, pressed && { transform: pressed.transform, boxShadow: pressed.boxShadow ?? '0px 0px 0px transparent' }, { transitionProperty: ['transform', 'borderRadius'], transitionDuration: 120, transitionTimingFunction: 'ease-out' }]}>
        {face && <LinearGradient colors={face} style={[StyleSheet.absoluteFill, corners]} />}
        <View style={look.lamp(on, lit)} />
        <View style={{ alignSelf: 'stretch', opacity: locked ? 0.38 : 1 }}>{children({ color: look.keyInk(on), fontSize: 14, fontWeight: look.bold, textAlign: 'center' })}</View>
      </Animated.View>
    </Pressable>
  );
}

// Crossfade and Sleep: a flat button with its name and where it stands
function SideButton({ look, short, on, name, onPress, children }: { look: DeckLook; short: boolean; on: boolean; name: string; onPress: () => void; children: (style: LabelStyle) => React.ReactNode }) {
  const own = look.side;
  const key = look.key(on, 1, 4);
  const ink = own ? (on ? own.inkOn : own.ink) : look.keyInk(on);
  return (
    <Tap
      kind="button"
      radius={18}
      haptic="light"
      onPress={onPress}
      accessibilityLabel={name}
      accessibilityState={{ selected: on }}
      style={[styles.sideBtn, own ? { borderRadius: 18, backgroundColor: on ? own.bgOn : own.bg } : key, { height: short ? 46 : 54 }]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: ink, fontSize: 15, fontWeight: look.bold, flexShrink: 1 }}>{name}</Text>
      {children({ color: ink, opacity: 0.68, flexShrink: 0, fontSize: 14, fontWeight: look.bold })}
    </Tap>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', borderCurve: 'continuous' },
  head: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  top: { height: TOP_H, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FOOT_H, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  keys: { flexDirection: 'row' },
  sideBtn: { flex: 1, borderCurve: 'continuous', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 14 },
  key: { alignItems: 'center', justifyContent: 'space-between', paddingTop: 14, paddingBottom: 14, paddingHorizontal: 3 },
});
