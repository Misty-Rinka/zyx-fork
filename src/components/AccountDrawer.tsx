import { ToonBadge, ToonFill } from './kit/ToonTile';
// 16/12 redesign (Tyson approved the four-style mock): fewer items and one colour per style.
//   Header: avatar, name #tag, then "View profile ›" with the streak ("🔥 28 days") on the same line.
//   Two small tiles: Notifications (red dot when unread) | My QR code (opens the QR popup).
//   The wide My Collection tile with a progress bar, then Theme (opens Theme Studio) | History, Import | Edit Home.
//   A wide shimmering Support ZYX tile, then one short list: Country, Language, Settings.
//   Dot: every tile is recessed (in dark mode the wells are a step lighter than the panel so the depth shows).
//   Pop, Material and Glass keep their own cards: Pop outlined with a hard shadow, Material tonal, Glass frosted.
// Kept from before: fixed (no scrolling), swipe right or tap the page to close, sideways the panel splits in two.
// 20/12: the panel pushes the app aside instead of covering it (DrawerPush below).
// Motion: the panel slides in on a no-bounce spring (~300 ms); the tiles fade in one after another; the Support
// gradient drifts and a sheen passes over it (transforms only, on the UI thread). Reduce Motion: plain fades, no shimmer.
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Modal } from './kit/Modal';
import { Text } from './T';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from './kit/Blur';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, interpolate, makeMutable, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { PageBackdrop } from './AppBackground';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { SPRING_SETTLE } from '../theme/motion';
import { skinMode } from '../theme/skin';
import { popMode } from '../theme/pop';
import { useT } from '../i18n';
import { useNav } from '../nav/Nav';
import { useProfile } from '../data/profile';
import { useUnreadCount } from '../data/notifications';
import { requestTab } from '../nav/homeEvents';
import { openMyQr } from './QrSheet';
import { Tap } from './Tap';
import { GlassNow, hasAppleGlass } from './Glass';
import { RingAvatar } from './StreakAvatar';
import { CenterMenu } from './CenterMenu';
import { CountryPicker } from './CountryPicker';
import { useCountry } from '../data/country';
import { LANGUAGES } from '../i18n';
import { useStreak } from '../data/streak';
import { useFrame } from '../data/frames';
import { CAPACITY, useCollection } from '../data/collection';
import { DockGlyph } from './DockIcons';

// open from anywhere (the avatar in TopCluster)
const subs = new Set<() => void>();
export function openAccountDrawer() {
  subs.forEach((f) => f());
}

const SPRING = SPRING_SETTLE; // shared: comes to rest with no overshoot (theme/motion.ts)
const RED = '#FF453A';
// Dot wells in the panel. Dark: a step lighter than the panel (#0A0A0A) with a deeper inner shadow and a lit lower
// edge, so the depth reads (Tyson 16/12: the app's #030303 well was too dark to see). Light: the app's own well.
const DOT_WELL_DARK = { backgroundColor: '#151515', boxShadow: 'inset 0px 3px 7px #000000, inset 0px -1px 0px rgba(255,255,255,0.12)' };
const SUPPORT = ['#E8558F', '#9A55F0', '#4A78F0', '#25B5AE', '#E8558F', '#9A55F0', '#4A78F0'] as const;

type Icon = React.ComponentProps<typeof Ionicons>['name'];

// The Support ZYX gradient: a wide strip that drifts left forever, with a soft white sheen crossing every few seconds
function Shimmer({ width }: { width: number }) {
  const reduced = useReducedMotion();
  const drift = useSharedValue(0);
  const sheen = useSharedValue(-1);
  useEffect(() => {
    if (reduced) return;
    drift.set(withRepeat(withTiming(1, { duration: 7000, easing: Easing.linear }), -1, false));
    sheen.set(withRepeat(withTiming(1.6, { duration: 3200, easing: Easing.bezier(0.45, 0, 0.55, 1) }), -1, false));
  }, [reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  const strip = useAnimatedStyle(() => ({ transform: [{ translateX: -drift.get() * width * 2 }] }));
  const shine = useAnimatedStyle(() => ({ transform: [{ translateX: sheen.get() * width }, { skewX: '-18deg' }] }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: width * 3 }, strip]}>
        <LinearGradient colors={SUPPORT} start={{ x: 0, y: 0.3 }} end={{ x: 1, y: 0.7 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {!reduced && (
        <Animated.View style={[{ position: 'absolute', top: -10, bottom: -10, left: 0, width: width * 0.35 }, shine]}>
          <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.42)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      )}
    </View>
  );
}

// 20/12 (Tyson, "like Spotify", his sketch): the panel no longer lies over the app. The whole app (background, tabs,
// pages, dock, mini player) is pushed to the left by the panel's width and keeps a strip on screen with its two right
// corners rounded; the panel follows its edge. drawerShift = how far the app is pushed, in points (UI thread).
const drawerShift = makeMutable(0);
const drawerDim = makeMutable(0); // 0..1, how dark the pushed app is
const pushSubs = new Set<(on: boolean) => void>();
// Shape (20/12, second pass): the app (screen A) keeps its rounded right corners while pushed, and the panel (screen
// B) hugs that curve. So the panel's SURFACE is drawn here, behind the app, across the whole screen: the app's round
// corners then reveal the panel itself. The Modal above only carries the panel's content, on a clear background.
export function DrawerPush({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  const [on, setOn] = useState(false);
  useEffect(() => {
    pushSubs.add(setOn);
    return () => void pushSubs.delete(setOn);
  }, []);
  const dark = theme.colors.glassTint === 'dark';
  const flat = theme.style === 'dot' || theme.style === 'material' || theme.style === 'cartoon' || theme.style === 'pop';
  const moved = useAnimatedStyle(() => {
    const d = drawerShift.get();
    const r = interpolate(d, [0, 40], [0, 34], 'clamp');
    return { transform: [{ translateX: -d }], borderTopRightRadius: r, borderBottomRightRadius: r };
  });
  const dim = useAnimatedStyle(() => ({ opacity: drawerDim.get() }));
  return (
    <View style={{ flex: 1 }}>
      {on &&
        (flat ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: theme.style === 'material' ? theme.colors.surface : theme.colors.bg }]} />
        ) : (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <PageBackdrop />
            <BlurView flat="panel" intensity={70} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? 'rgba(40,44,54,0.35)' : 'rgba(255,255,255,0.35)' }]} />
          </View>
        ))}
      <Animated.View style={[{ flex: 1, overflow: 'hidden', borderCurve: 'continuous' }, moved]}>
        {children}
        {/* the pushed app goes a little darker; inside the rounded shape, so the corners stay clean */}
        {on && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: dark ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.12)' }, dim]} />}
        {/* Pop: the app's edge beside the panel is an ink line, like every Pop surface (an overlay, so nothing re-lays out) */}
        {on && theme.style === 'pop' && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRightWidth: popMode.line, borderColor: popMode.ink, borderTopRightRadius: 34, borderBottomRightRadius: 34 }]} />}
      </Animated.View>
    </View>
  );
}

export function AccountDrawer() {
  const { theme, setLanguage } = useTheme();
  const country = useCountry();
  const [countryOpen, setCountryOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const t = useT();
  const { push } = useNav();
  const profile = useProfile();
  const unread = useUnreadCount();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const inCollection = useCollection().filter(Boolean).length;
  const land = width > height;
  // sideways (12/12): 74% so the left column has room for its controls; upright: room for two tiles side by side
  const W = land ? Math.min(660, Math.round(width * 0.74)) : Math.min(330, Math.round(width * 0.84));
  const streak = useStreak();
  const frame = useFrame();
  const dark = theme.colors.glassTint === 'dark';
  const style = theme.style;
  const dot = style === 'dot';
  const mat = style === 'material';
  const pop = style === 'pop';
  const toon = style === 'cartoon';
  const flat = dot || mat || pop || toon; // a solid panel; Glass keeps the frosted one
  const text = flat ? theme.colors.text : dark ? '#F2F3F5' : '#15171B';
  const soft = flat ? theme.colors.textSecondary : dark ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.55)';
  const [open, setOpen] = useState(false);
  const x = useSharedValue(W); // panel offset: W = hidden off the right edge, 0 = open
  const shade = useSharedValue(0);
  const live = useSharedValue(0); // 1 while the panel is up: only then does the app follow it
  useAnimatedReaction(
    () => (live.get() ? Math.max(0, Math.min(W, W - x.get())) : 0),
    (d) => drawerShift.set(d),
  );
  useAnimatedReaction(
    () => (live.get() ? shade.get() : 0),
    (v) => drawerDim.set(v),
  );
  // Glass for all on iOS: the tiles are Apple's glass. It is not drawn when first built under a fade, and it waited
  // 0.38 s for its effect: here the tiles do not fade in and get their glass as they are built (20/12)
  const apple = hasAppleGlass && Platform.OS === 'ios' && theme.glass.material === 'all' && theme.style === 'glass';

  useEffect(() => {
    const f = () => setOpen(true);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  useEffect(() => {
    if (!open) return;
    x.set(W);
    live.set(1);
    pushSubs.forEach((f) => f(true));
    if (reduced) {
      x.set(0);
      shade.set(withTiming(1, { duration: 180 }));
    } else {
      x.set(withSpring(0, SPRING));
      shade.set(withTiming(1, { duration: 260 }));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => {
    live.set(0);
    pushSubs.forEach((f) => f(false));
    setOpen(false);
  };
  const close = (velocity = 0) => {
    shade.set(withTiming(0, { duration: 200 }));
    if (reduced) {
      x.set(withTiming(W, { duration: 160 }, () => scheduleOnRN(finish)));
      return;
    }
    x.set(withSpring(W, { ...SPRING, velocity, overshootClamping: true }, (done) => done && scheduleOnRN(finish)));
  };
  // run an action after the panel has started closing (pages open under it)
  const go = (fn: () => void) => () => {
    close();
    setTimeout(fn, 180);
  };

  const onUpdate = (e: { translationX: number }) => {
    'worklet';
    x.set(e.translationX < 0 ? e.translationX * 0.12 : e.translationX); // a little resistance when pulled left
    shade.set(1 - Math.max(0, e.translationX) / W);
  };
  const onDeactivate = (e: { translationX: number; velocityX: number }) => {
    'worklet';
    if (e.translationX > W * 0.3 || e.velocityX > 700) scheduleOnRN(close, Math.max(0, e.velocityX));
    else {
      x.set(withSpring(0, { ...SPRING, velocity: e.velocityX }));
      shade.set(withTiming(1, { duration: 160 }));
    }
  };
  const drag = usePanGesture({ activeOffsetX: 10, failOffsetY: [-16, 16], onUpdate, onDeactivate });

  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  // ---- the look of one tile in each style ----
  const R = mat ? 20 : pop ? 18 : 22;
  const card = (): ViewStyle =>
    toon ? {} : dot
      ? dark
        ? DOT_WELL_DARK
        : { backgroundColor: skinMode.look.dn, boxShadow: skinMode.look.dnShadow }
      : pop
        ? { backgroundColor: theme.colors.surface, borderWidth: Math.min(popMode.line, 2.5), borderColor: popMode.ink }
        : mat
          ? { backgroundColor: skinMode.look.float }
          : { backgroundColor: dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.055)', borderWidth: StyleSheet.hairlineWidth, borderColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.11)' };
  const tapShadow = pop ? ('self' as const) : ('none' as const);

  const GAP = toon ? 12 : 10;
  const small = height < (toon ? 900 : 760);
  // upright: header, small row, Collection (+8), two tile rows, Support and the list share the height
  // Cartoon: the block must hold a snow cap, a badge and two lines, whatever the phone's height (at 812 pt high the
  // shared formula gave 72 and the words ran out of the bottom, 22/12)
  const rowH = toon && !land ? (small ? 84 : 96) : land
    ? Math.max(58, Math.min(92, Math.floor((height - insets.top - insets.bottom - 24 - 60 - 48 - GAP * 4) / 3)))
    : Math.max(72, Math.min(100, Math.floor((height - insets.top - insets.bottom - (small ? 30 : 40) - 64 - 46 - 60 - 138 - GAP * 6 - 8 - (toon ? 72 : 0)) / 3)));
  let order = 0;
  const fade = () => (reduced || apple ? undefined : FadeIn.duration(220).delay(90 + order++ * 35));

  // a tile: icon at the top left, title and second line at the bottom
  const tile = (key: string, icon: Icon, label: string, sub: string, run: () => void, extra?: React.ReactNode) => (
    <Animated.View key={key} entering={fade()} style={{ flex: 1 }}>
      <Tap kind="card" radius={R} shadow={tapShadow} onPress={go(run)} accessibilityLabel={`${label}, ${sub}`} style={[styles.tile, card(), { height: rowH, borderRadius: R }, toon && { padding: 14, paddingTop: small ? 17 : 20, paddingBottom: small ? 7 : 10 }]}>
        {toon ? <ToonFill /> : null}
        {toon ? <View><ToonBadge color={TOON_BADGE[key] ?? theme.colors.accent} size={small ? 26 : 30}><Ionicons name={icon} size={small ? 16 : 18} color="#FFFFFF" /></ToonBadge></View> : <Ionicons name={icon} size={22} color={text} />}
        {extra}
        <View>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ color: text, fontSize: dot ? 18 : 15, fontWeight: '700' }}>{label}</Text>
          <Text numberOfLines={1} style={{ color: soft, fontSize: dot ? 14 : 12, fontWeight: '600', marginTop: 1 }}>{sub}</Text>
        </View>
      </Tap>
    </Animated.View>
  );
  // a small tile: icon and label side by side
  const mini = (key: string, icon: Icon, label: string, run: () => void, alert?: boolean) => (
    <Animated.View key={key} entering={fade()} style={{ flex: 1 }}>
      <Tap kind="card" radius={R} shadow={tapShadow} onPress={run} accessibilityLabel={alert ? `${label}, ${t('noti.newCount', { n: unread > 99 ? '99+' : String(unread) })}` : label} style={[styles.mini, card(), { borderRadius: R }, toon && { height: 50, paddingTop: 7 }]}>
        {toon ? <ToonFill snow={0.6} /> : null}
        <Ionicons name={icon} size={18} color={text} />
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: text, fontSize: dot ? 16 : 13.5, fontWeight: '700', flexShrink: 1 }}>{label}</Text>
        {alert && <View style={styles.alert} />}
      </Tap>
    </Animated.View>
  );

  if (!open) return null;

  const styleName = style === 'haze' ? t('studio.kind.default') : style === 'glass' ? 'In development' : style === 'pop' ? 'Pop' : style === 'dot' ? 'Dot' : toon ? 'Cartoon' : 'Material';
  const meEl = (
    <View style={styles.me}>
      <Tap kind="card" radius={30} onPress={go(() => requestTab('library'))} accessibilityLabel={profile.name}>
        {/* avatar frames are hidden in Dot and Material (11/12) */}
        <RingAvatar size={small ? 52 : 58} ring={streak.border} frame={dot || mat ? null : frame} animated uri={profile.avatar} color={profile.avatarColor} initial={profile.name.slice(0, 1).toUpperCase()} />
      </Tap>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: text, fontSize: dot ? 25 : 20, fontWeight: '800' }}>
          {profile.name}
          {profile.tag ? <Text style={{ color: soft, fontSize: dot ? 16 : 14, fontWeight: '500' }}>{` #${profile.tag}`}</Text> : null}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 3 }}>
          <Pressable onPress={go(() => requestTab('library'))} hitSlop={8} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text numberOfLines={1} style={{ color: mat ? theme.colors.accentText : soft, fontSize: dot ? 16 : 13, fontWeight: '600' }}>{t('drawer.viewProfile')}</Text>
            <Ionicons name="chevron-forward" size={13} color={mat ? theme.colors.accentText : soft} />
          </Pressable>
          <Pressable onPress={go(() => push({ type: 'borders' }))} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('drawer.sub.streak', { n: String(streak.current) })} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Ionicons name="flame-outline" size={14} color={soft} />
            <Text numberOfLines={1} style={{ color: soft, fontSize: dot ? 16 : 13, fontWeight: '600' }}>{t('drawer.streakDays', { n: String(streak.current) })}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  const minisEl = (
    <View style={{ flexDirection: 'row', gap: GAP }}>
      {mini('noti', 'notifications-outline', t('noti.title'), go(() => push({ type: 'notifications' })), unread > 0)}
      {mini('qr', 'qr-code-outline', t('profile.myQr'), go(() => setTimeout(openMyQr, 100)))}
    </View>
  );

  // the wide Collection tile with its progress bar
  const share = Math.min(1, inCollection / Math.max(1, CAPACITY));
  const colBg: ViewStyle = dot ? card() : pop ? { ...card(), backgroundColor: theme.colors.accent } : mat ? { backgroundColor: skinMode.look.tint, borderRadius: 28 } : card();
  const colText = pop ? '#111111' : toon ? '#FFFFFF' : text;
  const colSoft = pop ? 'rgba(17,17,17,0.72)' : toon ? 'rgba(255,255,255,0.86)' : soft;
  const barTrack = dot ? (dark ? '#050505' : '#CFCFCB') : pop ? 'rgba(0,0,0,0.15)' : toon ? 'rgba(40,20,110,0.3)' : 'rgba(128,128,128,0.28)';
  const barFill = dot ? text : pop ? '#111111' : mat ? theme.colors.accent : toon ? '#FFF8EC' : text;
  const collectionEl = (
    <Animated.View entering={fade()}>
      <Tap kind="card" radius={mat ? 28 : R} shadow={tapShadow} onPress={go(() => push({ type: 'myCollection' }))} accessibilityLabel={`${t('drawer.collection')}, ${t('drawer.sub.collection', { n: String(inCollection), max: String(CAPACITY) })}`} style={[styles.tile, colBg, { height: toon ? (small ? 90 : 104) : rowH + 8, borderRadius: mat ? 28 : R }, toon && { paddingTop: small ? 20 : 24, paddingBottom: 12 }, !flat && { overflow: 'hidden' }]}>
        {toon ? <ToonFill color={theme.colors.accent} snow={0.85} /> : null}
        {!flat && <LinearGradient colors={['rgba(96,76,210,0.45)', 'rgba(204,74,146,0.3)', 'rgba(240,150,70,0.26)']} locations={[0, 0.6, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
        {toon ? (
          <>
            {/* as in the mock: the badge beside the two lines, the bar under them */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: small ? 34 : 40, height: small ? 34 : 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.22)', boxShadow: '0px 3px 0px rgba(40,20,110,0.25)', alignItems: 'center', justifyContent: 'center' }}>
                <DockGlyph id="library" size={small ? 19 : 22} color={colText} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ color: colText, fontSize: 17, fontWeight: '800' }}>{t('drawer.collection')}</Text>
                <Text numberOfLines={1} style={{ color: colSoft, fontSize: 12.5, fontWeight: '600' }}>{t('drawer.sub.collection', { n: String(inCollection), max: String(CAPACITY) })}</Text>
              </View>
            </View>
            <View style={{ height: 9, borderRadius: 5, backgroundColor: barTrack }}>
              <View style={{ width: `${share * 100}%`, height: '100%', borderRadius: 5, backgroundColor: barFill }} />
            </View>
          </>
        ) : (
          <>
        <DockGlyph id="library" size={22} color={colText} />
        <View>
          <Text numberOfLines={1} style={{ color: colText, fontSize: dot ? 19 : 15, fontWeight: '700' }}>{t('drawer.collection')}</Text>
          <Text numberOfLines={1} style={{ color: colSoft, fontSize: dot ? 14 : 12, fontWeight: '600', marginTop: 1 }}>{t('drawer.sub.collection', { n: String(inCollection), max: String(CAPACITY) })}</Text>
          <View style={[styles.bar, { backgroundColor: barTrack }, pop && { borderWidth: 1.5, borderColor: '#111111' }]}>
            <View style={{ width: `${share * 100}%`, height: '100%', borderRadius: 3, backgroundColor: barFill }} />
            {dot && <View style={[styles.barDot, { left: `${share * 100}%` }]} />}
          </View>
        </View>
          </>
        )}
      </Tap>
    </Animated.View>
  );

  // Theme: the four styles as small swatches, and the one in use
  const swatches = (
    <View style={styles.swatches}>
      {['#1A1A1A', '#FFD43B', '#6750A4', '#9EB7FF'].map((c, i) => (
        <View key={i} style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c, borderWidth: i === 0 ? StyleSheet.hairlineWidth : 0, borderColor: 'rgba(128,128,128,0.7)' }} />
      ))}
    </View>
  );
  const gridEl = (
    <View style={{ gap: toon ? (small ? 22 : 24) : GAP }}>
      <View style={{ flexDirection: 'row', gap: GAP }}>
        {tile('theme', 'color-palette-outline', t('drawer.theme'), `${styleName} · ${dark ? t('drawer.dark') : t('drawer.light')}`, () => push({ type: 'themeStudio' }), swatches)}
        {tile('history', 'time-outline', t('lib.history'), t('drawer.sub.history'), () => push({ type: 'stats' }))}
      </View>
      <View style={{ flexDirection: 'row', gap: GAP }}>
        {tile('import', 'download-outline', t('drawer.import'), t('drawer.sub.import'), () => push({ type: 'import' }))}
        {tile('home', 'options-outline', t('home.edit.title'), t('drawer.sub.editHome'), () => push({ type: 'homeEdit' }))}
      </View>
    </View>
  );

  const supW = land ? Math.round(W * 0.56) - 32 : W - 32;
  const supEdge: ViewStyle = dot
    ? { boxShadow: 'inset 0px 2px 6px rgba(0,0,0,0.35), inset 0px -1px 0px rgba(255,255,255,0.25)', borderRadius: 22 }
    : pop
      ? { borderWidth: Math.min(popMode.line, 2.5), borderColor: popMode.ink, borderRadius: 18 }
      : mat
        ? { borderRadius: 28 }
        : toon
          ? { borderRadius: 20 }
          : { borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', borderRadius: 22 };
  const supportEl = (
    <Animated.View entering={fade()}>
      <Tap kind="card" radius={supEdge.borderRadius as number} shadow={tapShadow} onPress={go(() => push({ type: 'support' }))} accessibilityLabel={t('drawer.supportTitle')} style={[styles.support, supEdge, toon ? { height: 64, paddingTop: 8 } : { overflow: 'hidden' }]}>
        {toon ? <ToonFill color="#FF6B8A" snow={0.7} /> : <Shimmer width={supW} />}
        <Ionicons name="heart-outline" size={22} color="#FFFFFF" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[styles.supText, { fontSize: dot ? 19 : 15 }]}>{t('drawer.supportTitle')}</Text>
          <Text numberOfLines={1} style={[styles.supText, { fontSize: dot ? 14 : 12, fontWeight: '600', opacity: 0.88 }]}>{t('drawer.sub.support')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
      </Tap>
    </Animated.View>
  );

  const line = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
  const row = (key: string, icon: Icon, label: string, value: string | null, run: () => void, first?: boolean) => (
    <Pressable key={key} onPress={run} accessibilityRole="button" accessibilityLabel={value ? `${label}: ${value}` : label} style={({ pressed }) => [styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: pop ? popMode.ink : line }, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={19} color={text} />
      <Text numberOfLines={1} style={{ color: text, fontSize: dot ? 18 : 14.5, fontWeight: pop ? '700' : '500', flex: 1 }}>{label}</Text>
      {value ? <Text style={{ color: soft, fontSize: dot ? 16 : 13.5 }}>{value}</Text> : <Ionicons name="chevron-forward" size={15} color={soft} />}
    </Pressable>
  );
  const listEl = (
    <Animated.View entering={fade()} style={[card(), toon ? { paddingTop: 8 } : { borderRadius: R, overflow: 'hidden' }, pop && popMode.offset ? { boxShadow: `${popMode.offset}px ${popMode.offset}px 0px ${popMode.shadow}` } : null]}>
      {toon ? <ToonFill /> : null}
      {row('country', 'earth-outline', t('country.short'), country || '—', () => setCountryOpen(true), true)}
      {row('lang', 'language-outline', t('settings.language'), theme.language === 'vi' ? 'Tiếng Việt' : 'English', () => setLangOpen(true))}
      {row('settings', 'settings-outline', t('tab.settings'), null, go(() => push({ type: 'settings' })))}
    </Animated.View>
  );


  return (
    <Modal name="AccountDrawer" visible transparent animationType="none" statusBarTranslucent onRequestClose={() => close()} supportedOrientations={['portrait', 'landscape-left', 'landscape-right']}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        {/* the strip of the app left on screen: lightly dimmed, not blurred; tap to close. The swipe to the right works
            anywhere on screen, the strip and the left edge included */}
        <GestureDetector gesture={drag}>
        <View style={{ flex: 1 }}>
        {/* the dim over the app strip is drawn on the app itself (DrawerPush); here only the tap target */}
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel={t('common.cancel')} />
        <GlassNow>

          {/* content only: the panel's surface is behind the app (DrawerPush) */}
          <Animated.View style={[styles.panel, { width: W }, panelStyle]}>
            {land ? (
              // sideways: left = me, the two small tiles and the list; right = Collection, the tiles and Support
              <View style={{ flex: 1, flexDirection: 'row', paddingTop: insets.top + 14, paddingBottom: insets.bottom + 12, paddingLeft: 20, paddingRight: 16 + insets.right, gap: 16 }}>
                <View style={{ flex: 0.44, justifyContent: 'space-between', gap: GAP }}>
                  {meEl}
                  {minisEl}
                  {listEl}
                </View>
                <View style={{ flex: 0.56, justifyContent: 'center', gap: GAP }}>
                  {collectionEl}
                  {gridEl}
                  {supportEl}
                </View>
              </View>
            ) : (
              <View style={{ flex: 1, paddingTop: insets.top + (small ? 14 : 22), paddingBottom: insets.bottom + 14, paddingHorizontal: 16, gap: GAP, justifyContent: 'space-between' }}>
                <View style={{ gap: GAP + 4 }}>
                  {meEl}
                  {minisEl}
                </View>
                {collectionEl}
                {gridEl}
                {supportEl}
                {listEl}
              </View>
            )}
          </Animated.View>
        </GlassNow>
        </View>
        </GestureDetector>
        <CountryPicker visible={countryOpen} onClose={() => setCountryOpen(false)} />
        <CenterMenu
          visible={langOpen}
          title={t('settings.language')}
          onClose={() => setLangOpen(false)}
          items={LANGUAGES.map((l) => ({ icon: theme.language === l.id ? ('checkmark-circle' as const) : ('ellipse-outline' as const), label: l.label, run: () => setLanguage(l.id) }))}
        />
      </GestureHandlerRootView>
    </Modal>
  );
}

const TOON_BADGE: Record<string, string> = { theme: '#FFB020', history: '#3FA9FF', import: '#2FB37F', home: '#FF6B5E' };
const styles = StyleSheet.create({
  // straight left edge, no line: the rounded edge now belongs to the app strip beside it (20/12)
  panel: { position: 'absolute', top: 0, bottom: 0, right: 0, overflow: 'hidden' },
  me: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { borderCurve: 'continuous', padding: 14, justifyContent: 'space-between' },
  mini: { height: 46, borderCurve: 'continuous', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12 },
  alert: { position: 'absolute', top: 9, right: 10, width: 7, height: 7, borderRadius: 4, backgroundColor: RED },
  swatches: { position: 'absolute', top: 16, right: 14, flexDirection: 'row', gap: 4 },
  bar: { height: 6, borderRadius: 3, marginTop: 8, overflow: 'visible', justifyContent: 'center' },
  barDot: { position: 'absolute', width: 6, height: 6, marginLeft: -3, borderRadius: 3, backgroundColor: RED },
  support: { height: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderCurve: 'continuous' },
  supText: { color: '#FFFFFF', fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  row: { height: 46, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
});
