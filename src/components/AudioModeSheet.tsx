// Audio mode as tiles (Homely layout, approved 07/12; replaces the old sound sheet). Opened by the headset button of
// the player. A floating stack at the bottom of the screen:
//  - grab handle
//  - the Audio mode pill: names only what is changed from the normal sound (8D, speed), never "Normal · Original"
//  - 8D tile with a switch, Sleep timer tile with a corner pill ("Off ▼") that opens a small list of times
//  - Speed tile: the app's stepped slider (4 stops, labels under them)
// 20/12: in the Glass look all of this is one glass sheet, with the Equalizer under Speed (see the block in Stack).
// Opening, the pieces rise one after another. Dragging the stack down, each piece follows the finger a little more
// than the one above it; let go past 180 pt (or flick) and it closes. The Log tile moved to Settings → Audio log.
import { EASE_OUT as EASE } from '../theme/motion';
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TurboModuleRegistry, useWindowDimensions, View } from 'react-native';
import { Modal } from './kit/Modal';
import { Text } from './T';
import Animated, { Easing, FadeIn, LinearTransition, SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useT } from '../i18n';
import { useTheme } from '../theme/ThemeProvider';
import { popMode } from '../theme/pop';
import { skinMode } from '../theme/skin';
import { FxSpeed, setEqOn, setFxMode, setFxSpeed, useEq, useFxMode, useFxSpeed } from '../player/fxEngine';
import { EqualizerPanel } from './EqualizerPanel';
import { HallPanel } from './HallPanel';
import Svg, { Path as SvgPath } from 'react-native-svg';
import { GlassNow } from './Glass';
import { cancelSleepTimer, sleepAtEndOfTrack, sleepMinutes, useSleepTimer } from '../player/sleepTimer';
import { useActionSheet } from './ActionSheet';
import { DetentSlider } from './DetentSlider';
import { BlurView } from './kit/Blur';
import { liveSleepTimer, sleepLeftMinutes } from './sleepTimerSheet';
import { Tap } from './Tap';

const STOPS: FxSpeed[] = ['slowed', 'normal', 'spedUp', 'nightcore'];
const PRESETS = [15, 30, 45, 60];
const ONE_SHEET = true; // 20/12: the one-sheet layout in every style (see Stack)
const SLEEP_MENU_H = 7 * 38 + 12; // seven rows and the popup's padding

// open / close from anywhere (the player's headset button)
let shown = false;
const subs = new Set<() => void>();
const setShown = (v: boolean) => {
  shown = v;
  subs.forEach((f) => f());
};
export const openAudioMode = () => setShown(true);
const useShown = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => shown);

export function AudioModeHost() {
  const open = useShown();
  return (
    <Modal name="AudioModeSheet" visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={() => setShown(false)} supportedOrientations={['portrait', 'landscape-left', 'landscape-right']}>
      {open && <Stack />}
    </Modal>
  );
}

function Stack() {
  const t = useT();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { openInput, toast } = useActionSheet();
  const drag = useSharedValue(0);
  const out = useSharedValue(0); // 0 → 1 while closing
  const scrim = useSharedValue(0);
  const [sleepOpen, setSleepOpen] = useState(false);
  const mode = useFxMode();
  const speed = useFxSpeed();
  const eq = useEq();
  const sleepRow = useRef<React.ComponentRef<typeof View>>(null);
  const [menuTop, setMenuTop] = useState(0); // where the sleep popup sits (Glass sheet): its top edge on screen
  const { height: winH } = useWindowDimensions();
  const sleep = liveSleepTimer(useSleepTimer());
  const [, tick] = useState(0);
  useEffect(() => {
    scrim.value = withTiming(1, { duration: 220 });
    if (sleep.kind !== 'at') return;
    const id = setInterval(() => tick((n) => n + 1), 30_000); // keep "23 min left" about right
    return () => clearInterval(id);
  }, [sleep.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => setShown(false);
  const close = () => {
    setSleepOpen(false);
    scrim.value = withTiming(0, { duration: 260 });
    out.value = withTiming(1, { duration: reduced ? 120 : 420, easing: EASE }, (done) => {
      if (done) scheduleOnRN(finish);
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
      if (e.translationY > 180 || e.velocityY > 900) {
        scheduleOnRN(close);
      } else drag.value = withSpring(0, { duration: 400, dampingRatio: 0.8, velocity: e.velocityY });
    },
  });
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value * Math.max(0, 1 - drag.value / 500) }));

  const pop = popMode.on;
  const eight = mode === '8d';
  const hallOn = mode === 'hall'; // Concert hall: heard alone, so 8D, Speed and the equalizer are dimmed while it is on
  const index = Math.max(0, STOPS.indexOf(speed));
  const stopLabel = (i: number) => t(`fx.speed.${STOPS[i]}` as const);
  const summary = [hallOn ? t('am.hall') : '', eight ? t('am.8dOn') : '', speed !== 'normal' ? (speed === 'slowedReverb' ? t('fx.speed.slowedReverb') : stopLabel(index)) : ''].filter(Boolean).join(' · ') || t('am.normal');
  const { accent, onAccent } = theme.colors;
  // Glass looks: dark see-through tiles with white text whatever the app's light / dark mode (Tyson 07/12: white
  // tiles over the player looked wrong in light mode). Pop: white tiles with ink, as before
  // Dot and Material (12/12, mock zyx-audio-mode-dot-material): the popup wears the app's style instead of dark tiles.
  //   Dot       tiles and the pill are raised; icon wells, the switch track, the chips and the slider groove are pressed
  //             in; a tile that is on is one step darker (light) or lighter (dark) and its switch / chip shows the red dot
  //   Material  tonal tiles, squared icon blocks, the Material switch with a tick, an outlined chip, the thick slider;
  //             a tile that is on takes the accent's container colour
  const sk = skinMode.id;
  const L = skinMode.look;
  const C = theme.colors;
  const text = popMode.on ? popMode.ink : sk ? C.text : '#FFFFFF';
  const textSecondary = popMode.on ? 'rgba(17,17,17,0.6)' : sk ? C.textSecondary : 'rgba(255,255,255,0.65)';
  const sleepShort = sleep.kind === 'off' ? t('am.off') : sleep.kind === 'endOfTrack' ? t('sleep.chipEnd') : sleep.minutes === 60 ? t('am.hour') : t('sleep.chipMin', { n: sleep.minutes });
  const sleepSub = sleep.kind === 'off' ? t('am.off') : sleep.kind === 'endOfTrack' ? t('am.stopsEnd') : t('sleep.tileLeft', { n: sleepLeftMinutes(sleep) });
  const pickSleep = (v: number | 'end' | 'off' | 'custom') => {
    setSleepOpen(false);
    if (v === 'off') return cancelSleepTimer();
    if (v === 'end') return sleepAtEndOfTrack();
    if (v === 'custom') {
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
      return;
    }
    sleepMinutes(v);
  };
  const sleepOpts: { label: string; v: number | 'end' | 'off' | 'custom'; on: boolean }[] = [
    { label: t('am.off'), v: 'off', on: sleep.kind === 'off' },
    ...PRESETS.map((n) => ({ label: n === 60 ? t('am.hour') : t('sleep.chipMin', { n }), v: n, on: sleep.kind === 'at' && sleep.minutes === n })),
    { label: t('sleep.chipEnd'), v: 'end', on: sleep.kind === 'endOfTrack' },
    { label: t('am.custom'), v: 'custom', on: sleep.kind === 'at' && !PRESETS.includes(sleep.minutes) },
  ];
  const sleepOn = sleep.kind !== 'off';
  const chipFg = skinMode.id === 'material' ? (sleepOn ? theme.colors.onAccent : theme.colors.text) : skinMode.id === 'dot' ? theme.colors.text : sleepOn && !popMode.on ? '#FFFFFF' : '#1B1B1B'; // the sleep chip's text

  const ink = popMode.ink;
  const dotSk = sk === 'dot';
  const matSk = sk === 'material';
  const offSkin = pop ? styles.popEdge : dotSk ? { backgroundColor: L.up, boxShadow: L.upShadow } : matSk ? { backgroundColor: skinMode.dark ? L.dn : C.bg } : null;
  const tileBg = matSk ? (skinMode.dark ? L.dn : C.bg) : L.up;
  const onSkin = pop
    ? { backgroundColor: accent, borderWidth: 2.5, borderColor: ink, boxShadow: `4px 4px 0px ${ink}` }
    : dotSk
      ? { backgroundColor: skinMode.dark ? '#2B2B2B' : '#E3E3DF', boxShadow: L.upShadow }
      : matSk
        ? { backgroundColor: L.tint }
        : { backgroundColor: accent };
  const onText = sk ? C.text : onAccent; // text on a tile that is on
  const icBase = pop ? { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: ink } : dotSk ? { backgroundColor: L.dn, boxShadow: L.dnShadow } : matSk ? { backgroundColor: L.tonal, borderRadius: 16 } : { backgroundColor: 'rgba(255,255,255,0.92)' };
  const icOn = pop || dotSk ? icBase : matSk ? { backgroundColor: accent, borderRadius: 16 } : { backgroundColor: 'rgba(27,27,27,0.12)' }; // the icon well of a tile that is on
  const icFg = sk ? C.text : '#1B1B1B';
  const icOnFg = matSk ? onAccent : icFg;
  // the pressed-in parts of a tile: switch track, sleep chip
  const sunk = dotSk ? { backgroundColor: L.dn, boxShadow: L.dnShadow } : null;
  const menuSkin = pop
    ? { backgroundColor: '#FFFFFF', borderWidth: 2.5, borderColor: ink, boxShadow: `4px 4px 0px ${ink}` }
    : sk
      ? { backgroundColor: L.float, boxShadow: L.floatShadow }
      : { backgroundColor: 'rgba(38,38,44,0.97)', boxShadow: '0px 16px 40px rgba(0,0,0,0.45)' };

  // 20/12 (Tyson's approved mock, then "the same in the other themes"): everything in ONE sheet, like the queue: 8D,
  // sleep timer, speed, then Equalizer. Turning the equalizer on makes the sheet taller and shows its controls.
  // Glass = a dark glass sheet. Pop = a white sheet with the ink outline and hard shadow. Dot and Material = the
  // style's floating surface. The tile stack further down is the layout before this one, kept until this has been
  // tried on phones in every style.
  if (ONE_SHEET) {
    const dk = !pop && (!sk || skinMode.dark); // the sheet is dark
    const n = (a: number) => (dk ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`);
    const line = n(0.14);
    // what is on: Dot has no accent colour (black / white with a red dot), Pop = accent with ink text
    const onBg = dotSk ? C.text : accent;
    const onFg = dotSk ? C.bg : pop ? ink : onAccent;
    const sheetSkin = pop ? { backgroundColor: '#FFFFFF', borderWidth: 2.5, borderColor: ink, boxShadow: `4px 4px 0px ${ink}` } : sk ? { backgroundColor: L.float, boxShadow: L.floatShadow } : null;
    const sw = (on: boolean) => (
      <View style={[styles.gSw, { backgroundColor: pop ? (on ? ink : '#FFFFFF') : on ? onBg : n(0.22) }, pop && { borderWidth: 2, borderColor: ink, padding: 1 }]}>
        <View style={[styles.gKnob, { transform: [{ translateX: on ? 20 : 0 }], backgroundColor: pop ? (on ? accent : ink) : on ? onFg : '#FFFFFF' }, dotSk && on && { alignItems: 'center', justifyContent: 'center' }]}>
          {dotSk && on && <View style={[styles.red, { backgroundColor: C.accentText }]} />}
        </View>
      </View>
    );
    const presetName = t(`eq.${eq.preset[eq.kind]}` as const);
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }, scrimStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('common.close')} />
        </Animated.View>
        <SheetIn drag={drag} out={out} reduced={reduced} h={winH} style={[styles.sheet, sheetSkin, pop && { overflow: 'visible' }, { bottom: insets.bottom + 12, maxHeight: winH - insets.top - insets.bottom - 36 }]}>
          <GlassNow>
          {!pop && !sk && <DarkGlass radius={34} />}
          <GestureDetector gesture={pan}>
            <View collapsable={false}>
              <View style={styles.handleZone}>
                <View style={[styles.handle, { backgroundColor: n(0.4) }]} />
              </View>
              <View style={styles.gHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: text, fontSize: 20, fontWeight: '800' }}>{t('fx.title')}</Text>
                  <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 12 }}>{summary}</Text>
                </View>
                <OutputChip fg={text} />
              </View>
            </View>
          </GestureDetector>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 6 }}>
            <Tap kind="row" radius={14} haptic="select" disabled={hallOn} onPress={() => setFxMode(eight ? 'off' : '8d')} accessibilityRole="switch" accessibilityLabel={t('am.8d')} accessibilityState={{ checked: eight, disabled: hallOn }} style={[styles.gRow, { borderBottomColor: line }, hallOn && { opacity: 0.45 }]}>
              <Ionicons name="radio-outline" size={22} color={text} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: text, fontSize: 16, fontWeight: '700' }}>{t('am.8d')}</Text>
                {eight && <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 12 }}>{t('am.8dSub')}</Text>}
                {hallOn && <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 12 }}>{t('am.hallLock')}</Text>}
              </View>
              {sw(eight)}
            </Tap>
            <Tap kind="row" radius={14} haptic="select" onPress={() => setFxMode(hallOn ? 'off' : 'hall')} accessibilityRole="switch" accessibilityLabel={t('am.hall')} accessibilityState={{ checked: hallOn }} style={[styles.gRow, { borderBottomColor: hallOn ? 'transparent' : line }]}>
              {/* a stage with its curtains drawn aside (own drawing: the icon sets have nothing like it) */}
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <SvgPath d="M3 4h18M3 4v13M21 4v13M12 4c-1 4-4 6-9 6.5M12 4c1 4 4 6 9 6.5M2 17h20M7 20.5h10" stroke={text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: text, fontSize: 16, fontWeight: '700' }}>{t('am.hall')}</Text>
                {hallOn && <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 12 }}>{t('am.hallSub')}</Text>}
              </View>
              {sw(hallOn)}
            </Tap>
            {hallOn && (
              <Animated.View entering={reduced ? undefined : FadeIn.duration(260).delay(80)} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: line }}>
                <HallPanel text={text} soft={textSecondary} accent={onBg} onAccent={onFg} dark={dk} ink={pop ? ink : undefined} />
              </Animated.View>
            )}
            <Tap
              ref={sleepRow}
              kind="row"
              radius={14}
              onPress={() => {
                if (sleepOpen) return setSleepOpen(false);
                // the popup drops down from this row, over it (like a pull-down menu); near the screen's bottom it is
                // moved up just enough to fit
                sleepRow.current?.measureInWindow((_x, y) => {
                  setMenuTop(Math.max(insets.top + 8, Math.min(y + 6, winH - insets.bottom - 12 - SLEEP_MENU_H)));
                  setSleepOpen(true);
                });
              }}
              accessibilityLabel={`${t('sleep.tile')}, ${sleepSub}`}
              accessibilityState={{ expanded: sleepOpen }}
              style={[styles.gRow, { borderBottomColor: line }]}
            >
              <Ionicons name={sleepOn ? 'moon' : 'moon-outline'} size={21} color={text} />
              <Text style={{ flex: 1, color: text, fontSize: 16, fontWeight: '700' }}>{t('sleep.tile')}</Text>
              <Text numberOfLines={1} style={{ color: sleepOn ? text : textSecondary, fontSize: 14, fontWeight: sleepOn ? '700' : '500', maxWidth: 150 }}>{sleepOn ? sleepSub : sleepShort}</Text>
              <Ionicons name={sleepOpen ? 'chevron-up' : 'chevron-down'} size={14} color={textSecondary} />
            </Tap>
            <View pointerEvents={hallOn ? 'none' : 'auto'} style={[{ paddingTop: 14, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: line }, hallOn && { opacity: 0.45 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 }}>
                <Ionicons name="speedometer-outline" size={22} color={text} />
                <Text style={{ flex: 1, color: text, fontSize: 16, fontWeight: '700' }}>{t('am.speed')}</Text>
                <Text style={{ color: textSecondary, fontSize: 14 }}>{hallOn ? t('am.hallLock') : speed === 'slowedReverb' ? t('fx.speed.slowedReverb') : stopLabel(index)}</Text>
              </View>
              <DetentSlider
                count={STOPS.length}
                index={index}
                labels={STOPS.map((_, i) => stopLabel(i))}
                onSelect={(i) => {
                  if (STOPS[i] !== speed) setFxSpeed(STOPS[i]);
                }}
                fill={pop ? ink : dotSk ? C.text : accent}
                thumb={pop ? accent : dotSk ? L.knob : matSk ? accent : '#FFFFFF'}
                track={pop ? 'rgba(27,27,27,0.25)' : dotSk ? L.dn : matSk ? L.tonal : 'rgba(255,255,255,0.3)'}
                dot={pop ? 'rgba(27,27,27,0.4)' : sk ? C.textSecondary : 'rgba(255,255,255,0.6)'}
                skin={dotSk ? { kind: 'dot', grooveShadow: L.dnShadow, knobShadow: L.knobShadow } : matSk ? { kind: 'material', gap: L.float } : undefined}
              />
              <View style={{ marginHorizontal: 12, height: 16 }}>
                {STOPS.map((_, i) => {
                  const lastI = STOPS.length - 1;
                  const edge = i === 0 ? { left: -12, textAlign: 'left' as const } : i === lastI ? { right: -12, textAlign: 'right' as const } : { left: `${(i / lastI) * 100}%` as const, marginLeft: -32, textAlign: 'center' as const };
                  return (
                    <Text key={STOPS[i]} numberOfLines={1} style={[{ position: 'absolute', top: 0, width: 64, fontSize: 12, fontWeight: '600', color: text, opacity: i === index ? 1 : 0.6 }, edge]}>
                      {stopLabel(i)}
                    </Text>
                  );
                })}
              </View>
            </View>
            <Tap kind="row" radius={14} haptic="select" disabled={hallOn} onPress={() => setEqOn(!eq.on)} accessibilityRole="switch" accessibilityLabel={t('eq.title')} accessibilityState={{ checked: eq.on, disabled: hallOn }} style={[styles.gRow, { borderBottomColor: 'transparent' }, hallOn && { opacity: 0.45 }]}>
              <Ionicons name="options-outline" size={22} color={text} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: text, fontSize: 16, fontWeight: '700' }}>{t('eq.title')}</Text>
                {hallOn ? <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 12 }}>{t('am.hallLock')}</Text> : eq.on && <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 12 }}>{presetName}</Text>}
              </View>
              {sw(eq.on && !hallOn)}
            </Tap>
            {eq.on && !hallOn && (
              <Animated.View entering={reduced ? undefined : FadeIn.duration(260).delay(80)}>
                <EqualizerPanel text={text} soft={textSecondary} accent={onBg} onAccent={onFg} dark={dk} ink={pop ? ink : undefined} />
              </Animated.View>
            )}
          </ScrollView>
          </GlassNow>
        </SheetIn>
        {/* the sleep timer's list of times: a small popup over the sheet, as before the one-sheet layout (Tyson 20/12) */}
        {sleepOpen && (
          <>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSleepOpen(false)} accessibilityLabel={t('common.close')} />
            <MenuPop reduced={reduced} style={[styles.sleepMenu, menuSkin, { right: 24, top: menuTop, bottom: undefined, width: 180 }]}>
              {sleepOpts.map((o) => (
                <Tap key={String(o.v)} kind="row" radius={13} haptic="select" onPress={() => pickSleep(o.v)} accessibilityState={{ selected: o.on }} style={[styles.sleepRow, o.on && { backgroundColor: pop ? '#FFE45C' : dotSk ? L.dn : matSk ? L.tonal : 'rgba(255,255,255,0.12)' }]}>
                  <Text style={{ color: pop ? ink : text, fontSize: 14, fontWeight: '600' }}>{o.label}</Text>
                  {o.on && <Ionicons name="checkmark" size={16} color={pop ? ink : text} />}
                </Tap>
              ))}
            </MenuPop>
          </>
        )}
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }, scrimStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('common.close')} />
      </Animated.View>
      <View style={[styles.stack, { bottom: insets.bottom + 16 }]}>
          <GestureDetector gesture={pan}>
          <View collapsable={false} style={{ gap: 10 }}>
          <Piece i={0} drag={drag} out={out} reduced={reduced}>
            <View style={styles.handleZone}>
              <View style={[styles.handle, { backgroundColor: pop ? ink : sk ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.7)' }]} />
            </View>
          </Piece>
          <Piece i={1} drag={drag} out={out} reduced={reduced}>
            <View style={[styles.pill, offSkin]}>
              {!pop && !sk && <DarkGlass radius={33} />}
              <View style={[styles.icon, { width: 50, height: 50 }, icBase, { borderRadius: 25 }, matSk && { backgroundColor: accent }]}>
                <Ionicons name="headset-outline" size={22} color={matSk ? onAccent : icFg} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: text, fontSize: 16, fontWeight: '700' }}>{t('fx.title')}</Text>
                <Text numberOfLines={1} style={{ color: textSecondary, fontSize: 12 }}>{summary}</Text>
              </View>
              <OutputChip fg={text} />
            </View>
          </Piece>
          </View>
          </GestureDetector>
          <View style={[styles.row, { zIndex: sleepOpen ? 5 : 1 }]}>
            <Piece i={2} drag={drag} out={out} reduced={reduced} style={{ flex: 1 }}>
              <Tap kind="card" radius={28} haptic="select" onPress={() => setFxMode(eight ? 'off' : '8d')} accessibilityLabel={t('am.8d')} accessibilityState={{ checked: eight }} style={[styles.tile, eight ? onSkin : offSkin]}>
                {!eight && !pop && !sk && <DarkGlass radius={28} />}
                <View style={styles.tileTop}>
                  <View style={[styles.icon, eight ? icOn : icBase]}>
                    <Ionicons name="radio-outline" size={20} color={eight ? icOnFg : icFg} />
                  </View>
                  {dotSk ? (
                    <View style={[styles.sw, sunk]}>
                      <View style={[styles.knob, { transform: [{ translateX: eight ? 26 : 0 }], backgroundColor: L.knob, boxShadow: L.knobShadow, alignItems: 'center', justifyContent: 'center' }]}>
                        {eight && <View style={[styles.red, { backgroundColor: C.accentText }]} />}
                      </View>
                    </View>
                  ) : matSk ? (
                    <View style={[styles.matSw, eight ? { backgroundColor: accent, borderColor: accent } : { backgroundColor: L.float, borderColor: C.textSecondary }]}>
                      <View style={eight ? [styles.matKnobOn, { backgroundColor: onAccent }] : [styles.matKnob, { backgroundColor: C.textSecondary }]}>
                        {eight && <Ionicons name="checkmark" size={15} color={accent} />}
                      </View>
                    </View>
                  ) : (
                    <View style={[styles.sw, eight ? { backgroundColor: pop ? ink : '#1B1B1B' } : { backgroundColor: pop ? '#FFFFFF' : 'rgba(255,255,255,0.9)' }, pop && { borderWidth: 2, borderColor: ink }]}>
                      <View style={[styles.knob, { transform: [{ translateX: eight ? 26 : 0 }], backgroundColor: eight ? (pop ? accent : '#FFFFFF') : pop ? ink : '#1B1B1B' }]} />
                    </View>
                  )}
                </View>
                <View>
                  <Text style={{ color: eight ? onText : text, fontSize: 17, fontWeight: '700' }}>{t('am.8d')}</Text>
                  <Text style={{ color: eight ? onText : textSecondary, fontSize: 13, marginTop: 2, opacity: eight ? 0.75 : 1 }}>{eight ? t('am.8dSub') : t('am.off')}</Text>
                </View>
              </Tap>
            </Piece>
            <Piece i={3} drag={drag} out={out} reduced={reduced} style={{ flex: 1 }}>
              <Tap kind="card" radius={28} onPress={() => setSleepOpen((o) => !o)} accessibilityLabel={t('sleep.tile')} style={[styles.tile, sleepOn ? onSkin : offSkin]}>
                {!sleepOn && !pop && !sk && <DarkGlass radius={28} />}
                <View style={styles.tileTop}>
                  <View style={[styles.icon, sleepOn ? icOn : icBase]}>
                    <Ionicons name={sleepOn ? 'moon' : 'moon-outline'} size={19} color={sleepOn ? icOnFg : icFg} />
                  </View>
                  <View
                    style={[
                      styles.sleepPill,
                      dotSk
                        ? sunk
                        : matSk
                          ? sleepOn
                            ? { backgroundColor: accent, borderRadius: 10 }
                            : { borderWidth: 1, borderColor: C.textSecondary, borderRadius: 10 }
                          : sleepOn
                            ? { backgroundColor: pop ? '#FFFFFF' : '#1B1B1B' }
                            : { backgroundColor: pop ? '#FFFFFF' : 'rgba(255,255,255,0.9)' },
                      pop && { borderWidth: 2, borderColor: ink },
                    ]}
                  >
                    {dotSk && sleepOn && <View style={[styles.red, { backgroundColor: C.accentText }]} />}
                    <Text numberOfLines={1} style={{ color: chipFg, fontSize: 12.5, fontWeight: '700', maxWidth: 70 }}>{sleepShort}</Text>
                    <Ionicons name={sleepOpen ? 'chevron-up' : 'chevron-down'} size={10} color={chipFg} />
                  </View>
                </View>
                <View>
                  <Text style={{ color: sleepOn ? onText : text, fontSize: 17, fontWeight: '700' }}>{t('sleep.tile')}</Text>
                  <Text numberOfLines={1} style={{ color: sleepOn ? onText : textSecondary, fontSize: 13, marginTop: 2, opacity: sleepOn ? 0.75 : 1 }}>{sleepSub}</Text>
                </View>
              </Tap>
              {sleepOpen && (
                <Animated.View style={[styles.sleepMenu, menuSkin]}>
                  {sleepOpts.map((o) => (
                    <Tap key={String(o.v)} kind="row" radius={13} haptic="select" onPress={() => pickSleep(o.v)} style={[styles.sleepRow, o.on && { backgroundColor: pop ? '#FFE45C' : dotSk ? L.dn : matSk ? L.tonal : 'rgba(255,255,255,0.12)' }]}>
                      <Text style={{ color: pop ? ink : text, fontSize: 14, fontWeight: '600' }}>{o.label}</Text>
                      {o.on && <Ionicons name="checkmark" size={16} color={pop ? ink : text} />}
                    </Tap>
                  ))}
                </Animated.View>
              )}
            </Piece>
          </View>
          <Piece i={4} drag={drag} out={out} reduced={reduced}>
            <View style={[styles.tile, styles.speedTile, offSkin]}>
              {!pop && !sk && <DarkGlass radius={28} />}
              <View style={[styles.tileTop, { alignItems: 'center' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={[styles.icon, icBase]}>
                    <Ionicons name="speedometer-outline" size={20} color={icFg} />
                  </View>
                  <View>
                    <Text style={{ color: text, fontSize: 17, fontWeight: '700' }}>{t('am.speed')}</Text>
                    <Text style={{ color: textSecondary, fontSize: 13 }}>{speed === 'slowedReverb' ? t('fx.speed.slowedReverb') : stopLabel(index)}</Text>
                  </View>
                </View>
              </View>
              <View>
                <DetentSlider
                  count={STOPS.length}
                  index={index}
                  labels={STOPS.map((_, i) => stopLabel(i))}
                  onSelect={(i) => {
                    if (STOPS[i] !== speed) setFxSpeed(STOPS[i]);
                  }}
                  fill={pop ? ink : dotSk ? C.text : accent}
                  thumb={dotSk ? L.knob : matSk ? accent : '#FFFFFF'}
                  track={pop ? 'rgba(27,27,27,0.25)' : dotSk ? L.dn : matSk ? L.tonal : 'rgba(255,255,255,0.3)'}
                  dot={pop ? 'rgba(27,27,27,0.4)' : sk ? C.textSecondary : 'rgba(255,255,255,0.6)'}
                  skin={dotSk ? { kind: 'dot', grooveShadow: L.dnShadow, knobShadow: L.knobShadow } : matSk ? { kind: 'material', gap: tileBg } : undefined}
                />
                <View style={{ marginHorizontal: 12, height: 16 }}>
                  {STOPS.map((_, i) => {
                    const last = STOPS.length - 1;
                    const edge = i === 0 ? { left: -12, textAlign: 'left' as const } : i === last ? { right: -12, textAlign: 'right' as const } : { left: `${(i / last) * 100}%` as const, marginLeft: -32, textAlign: 'center' as const };
                    return (
                      <Text key={STOPS[i]} numberOfLines={1} style={[{ position: 'absolute', top: 0, width: 64, fontSize: 12, fontWeight: '600', color: text, opacity: i === index ? 1 : 0.6 }, edge]}>
                        {stopLabel(i)}
                      </Text>
                    );
                  })}
                </View>
              </View>
            </View>
          </Piece>
      </View>
    </GestureHandlerRootView>
  );
}

// The sleep timer's popup: grows out of its top right corner (where the row's value sits) while it fades in, 160 ms
function MenuPop({ reduced, style, children }: { reduced: boolean; style?: object; children: React.ReactNode }) {
  const v = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) v.value = withTiming(1, { duration: 160, easing: EASE });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.92 + 0.08 * v.value }] }));
  return <Animated.View style={[style, { transformOrigin: 'top right' }, a]}>{children}</Animated.View>;
}

// The Glass look's single sheet: slides up from below the screen and back down, never fades. Apple's glass on the
// output chip (Glass for all) is not drawn under a fade and used to appear about half a second late; with a slide and
// GlassNow it is there from the first frame. When the equalizer opens or closes, the sheet's height change glides.
function SheetIn({ drag, out, reduced, h, style, children }: { drag: SharedValue<number>; out: SharedValue<number>; reduced: boolean; h: number; style?: object; children: React.ReactNode }) {
  const enter = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) enter.value = withTiming(1, { duration: 420, easing: EASE });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - enter.value) * h + drag.value + out.value * h }] }));
  return (
    <Animated.View layout={reduced ? undefined : LinearTransition.duration(320).easing(EASE)} style={[style, a]}>
      {children}
    </Animated.View>
  );
}

// One piece of the stack: rises in on open (staggered), follows a downward drag with a lag that grows down the stack,
// falls away on close
function Piece({ i, drag, out, reduced, style, children }: { i: number; drag: SharedValue<number>; out: SharedValue<number>; reduced: boolean; style?: object; children: React.ReactNode }) {
  const enter = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) enter.value = withDelay(i * 40, withTiming(1, { duration: 420, easing: EASE }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useAnimatedStyle(() => {
    const leave = Math.min(1, Math.max(0, out.value * 1.6 - i * 0.12));
    return {
      opacity: enter.value * (1 - leave),
      transform: [{ translateY: (1 - enter.value) * 60 + drag.value * (1 + i * 0.12) + leave * 520 }],
    };
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  stack: { position: 'absolute', left: 12, right: 12, gap: 10 },
  sheet: { position: 'absolute', left: 12, right: 12, borderRadius: 34, borderCurve: 'continuous', overflow: 'hidden' },
  gHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 6 },
  gRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  gSw: { width: 52, height: 32, borderRadius: 16, padding: 3 },
  gKnob: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF' },
  handleZone: { height: 30, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 44, height: 5, borderRadius: 3 },
  pill: { height: 66, borderRadius: 33, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 8, paddingRight: 16 },
  popEdge: { backgroundColor: '#FFFFFF', borderWidth: 2.5, borderColor: '#111111' },
  row: { flexDirection: 'row', gap: 10 },
  tile: { height: 170, borderRadius: 28, padding: 14, justifyContent: 'space-between', borderCurve: 'continuous' },
  speedTile: { height: 166 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  sw: { width: 58, height: 32, borderRadius: 16, padding: 3 },
  knob: { width: 26, height: 26, borderRadius: 13 },
  red: { width: 8, height: 8, borderRadius: 4 },
  matSw: { width: 52, height: 32, borderRadius: 16, borderWidth: 2, justifyContent: 'center' },
  matKnob: { width: 16, height: 16, borderRadius: 8, marginLeft: 6 },
  matKnobOn: { width: 24, height: 24, borderRadius: 12, marginLeft: 22, alignItems: 'center', justifyContent: 'center' },
  sleepPill: { height: 32, paddingLeft: 12, paddingRight: 10, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  sleepMenu: { position: 'absolute', right: 10, bottom: 120, width: 170, padding: 6, borderRadius: 20 },
  outChip: { height: 38, paddingLeft: 10, paddingRight: 12, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 6 },
  sleepRow: { height: 38, paddingHorizontal: 12, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});

// Dark see-through glass for the tiles: one static blur per tile (never animated) plus a light edge
export function DarkGlass({ radius }: { radius: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
      {/* flat="panel": in Dot and Material there is no blur, and the default dim layer left the tiles see-through, so the
          player behind showed through the text (12/12) */}
      <BlurView flat="panel" intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.28)' }]} />
    </View>
  );
}

// Where the sound goes (iPhone only, react-airplay 2.0.1, MIT): the chip names the current output ("AirPods",
// "Living room") and opens the phone's own picker. An app can't send sound to two Bluetooth devices itself; the
// picker offers iOS's Share Audio and several AirPlay speakers. Hidden on Android and on builds made before the
// library was added (its native part is missing there).
const hasAirplay = Platform.OS === 'ios' && !!TurboModuleRegistry.get('NativeAirplay');
type Airplay = typeof import('react-airplay');
type Route = ReturnType<Airplay['getAvAudioSessionRoutes']>[number];
const airplay = (): Airplay | null => {
  if (!hasAirplay) return null;
  try {
    return require('react-airplay') as Airplay;
  } catch {
    return null;
  }
};

function OutputChip({ fg }: { fg: string }) {
  const t = useT();
  const ap = airplay();
  const [routes, setRoutes] = useState<Route[]>(() => (ap ? ap.getAvAudioSessionRoutes() : []));
  useEffect(() => (ap ? ap.onAvAudioSessionRoutesChanged(setRoutes) : undefined), []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ap) return null;
  const phone = (r: Route) => /BuiltIn/i.test(String(r.portType));
  const names = Array.from(new Set(routes.map((r) => (phone(r) ? t('am.phone') : r.portName)))).filter(Boolean);
  const name = names.join(' + ') || t('am.phone');
  const pop = popMode.on;
  return (
    <Tap
      kind="button"
      radius={19}
      haptic="select"
      onPress={() => ap.showRoutePicker({ prioritizesVideoDevices: false })}
      accessibilityLabel={`${t('am.output')}: ${name}`}
      style={[
        styles.outChip,
        pop
          ? { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: popMode.ink }
          : skinMode.id === 'dot'
            ? { backgroundColor: skinMode.look.dn, boxShadow: skinMode.look.dnShadow }
            : skinMode.id === 'material'
              ? { backgroundColor: skinMode.look.tonal, borderRadius: 10 }
              : { backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)' },
      ]}
    >
      <Ionicons name="tv-outline" size={15} color={fg} />
      <Text numberOfLines={1} style={{ color: fg, fontSize: 12.5, fontWeight: '700', maxWidth: 110 }}>{name}</Text>
    </Tap>
  );
}
