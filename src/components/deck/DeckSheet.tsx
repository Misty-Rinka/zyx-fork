// Audio mode as a tape deck (23/12, Tyson's approved mock "ZYX sound sheet"; same layout in every style, colours and
// shapes in look.ts). From the top: header, the display with the speed ruler under it, five press-down keys.
//   - The display shows the page of the key pressed last. All pages are equally high, so the sheet never changes size.
//   - Concert hall and Underwater are heard alone: 8D, the other one, EQ and Speed are locked while one is on, and come
//     back as they were when it is turned off.
//   - Sleep shows and hides its page; its lamp is lit while a timer runs. With that page up, pressing a key that is
//     already on only goes back to its page; the next press turns it off.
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
import { useActionSheet } from '../ActionSheet';
import { liveSleepTimer } from '../sleepTimerSheet';
import { useT } from '../../i18n';
import { useTheme } from '../../theme/ThemeProvider';
import { useCoverTint } from '../../theme/coverTint';
import { EASE_OUT as EASE } from '../../theme/motion';
import { WATER_DEFAULT, resetHall, setDepth, setEqKind, setEqOn, setFxMode, setFxSpeed, useDepth, useEq, useFxMode, useFxSpeed, type EqKind, type FxSpeed } from '../../player/fxEngine';
import { sleepMinutes, useSleepTimer } from '../../player/sleepTimer';
import { OutputChip } from './OutputChip';
import { Sea } from './Sea';
import { EightPage, EqPage, FOOT_H, HallPage, PAGE_H, SleepKeyLabel, SleepOff, SleepPage, TapePage, TapeTime, Word } from './pages';
import { deckLook, hueOf, type DeckLook } from './look';

const STOPS: FxSpeed[] = ['slowed', 'normal', 'spedUp', 'nightcore'];
const TOP_H = 44;
const SCREEN_H = TOP_H + PAGE_H + FOOT_H;
let eightBefore = false; // 8D was on when Hall / Underwater took over: it comes back after

export function DeckSheet({ onClosed }: { onClosed: () => void }) {
  const t = useT();
  const { theme } = useTheme();
  const tint = useCoverTint();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { openInput, toast } = useActionSheet();
  const { width: winW, height: winH } = useWindowDimensions();
  const mode = useFxMode();
  const speed = useFxSpeed();
  const eq = useEq();
  const sleep = liveSleepTimer(useSleepTimer());
  const [sleepPage, setSleepPage] = useState(false);
  const hue = hueOf(tint?.accent);
  const look = useMemo(() => deckLook(theme.colors, theme.style, hue), [theme, hue]);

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
  const press = (on: boolean, flip: () => void) => () => {
    if (sleepPage && on) return setSleepPage(false); // only back to its page
    setSleepPage(false);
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
    { id: 'sleep', name: t('sleep.title'), label: '', on: sleepPage || sleep.kind !== 'off', off: false, run: () => setSleepPage((v) => !v) },
  ];
  const custom = () => {
    close();
    setTimeout(
      () =>
        openInput({
          title: t('sleep.customTitle'),
          placeholder: t('sleep.customHint'),
          numeric: true,
          onSubmit: (s) => {
            const n = Number(s.trim().replace(',', '.'));
            if (!Number.isInteger(n) || n < 1 || n > 600) return;
            sleepMinutes(n);
            toast(t('sleep.toastMin', { n }));
          },
        }),
      450
    );
  };

  // ---- sizes. Landscape: the display on the left, ruler and keys on the right
  const wide = winW > winH;
  const short = !wide && winH - insets.top - insets.bottom < 640; // small phones: lower keys, so nothing has to scroll
  const edge = Number(look.sheet.borderWidth) || 0;
  const sheetW = Math.min(winW - insets.left - insets.right - 24, wide ? 760 : 460);
  const inner = sheetW - 2 * edge - 40;
  const screenW = Math.round(wide ? inner * 0.52 : inner);
  const w = screenW - 2 * (Number(look.screen.borderWidth) || 0);

  const page = sleepPage ? 'sleep' : sea ? 'sea' : hall ? 'hall' : eqOn ? 'eq' : eight ? '8d' : 'tape';
  const title = { sleep: t('sleep.title'), sea: t('deck.water'), hall: t('am.hall'), eq: eight ? `${t('eq.title')}, 8D` : t('eq.title'), '8d': t('am.8d'), tape: t('am.normal') }[page];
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
      {page === 'sleep' && <SleepPage look={look} sleep={sleep} onCustom={custom} />}
      {(wet || page === 'hall') && (
        <View pointerEvents="box-none" style={styles.bottom}>
          <Text style={{ color: wet ? wetInk : look.soft, fontSize: 12, flexShrink: 1 }}>{t('deck.alone')}</Text>
          <Word look={wet ? { ...look, on: wetInk } : look} label={t('deck.reset')} onPress={() => (wet ? setDepth(WATER_DEFAULT) : resetHall())} />
        </View>
      )}
    </View>
  );
  const ruler = <Ruler look={look} w={wide ? inner - screenW - 16 : w} speed={speed} locked={alone} />;
  const tray = (
    <View style={[styles.keys, look.tray]}>
      {keys.map((k, i) => (
        <DeckKey key={k.id} look={look} short={short} i={i} n={keys.length} on={k.on} lit={k.id === 'sleep' ? sleep.kind !== 'off' : k.on} locked={k.off} name={k.name} onPress={k.run}>
          {(style) =>
            k.id === 'sleep' ? (
              <SleepKeyLabel sleep={sleep} style={style} />
            ) : (
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={style}>
                {k.label}
              </Text>
            )
          }
        </DeckKey>
      ))}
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
                <View style={box}>{ruler}</View>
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

const styles = StyleSheet.create({
  sheet: { position: 'absolute', borderCurve: 'continuous' },
  head: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  top: { height: TOP_H, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FOOT_H, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  keys: { flexDirection: 'row' },
  key: { alignItems: 'center', justifyContent: 'space-between', paddingTop: 14, paddingBottom: 14, paddingHorizontal: 3 },
});
