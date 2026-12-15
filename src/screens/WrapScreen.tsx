// Wrap (15/12): the year in listening, told as a flight in seven story screens. Always drawn in Dot, whatever style
// the app is in; opened from the foil bar on Home (components/WrapPill.tsx), which floods the screen with its own
// foil before the first screen shows. Numbers come from the play history on this phone (data/db.ts getWrapData).
//   1 Boarding pass   2 Your route   3 Top destinations   4 Most flown route   5 Window seat   6 Baggage claim   7 Landed
// Tap the right side for the next screen, the left third to go back. Screens 1–4 move on by themselves.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, Image, Pressable, StatusBar, StyleSheet, Text as RNText, View, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, SlideInDown, SlideInUp, SlideOutDown, SlideOutUp, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { skinPalette } from '../theme/skin';
import { fontsLoaded } from '../theme/fonts';
import { SmartImage } from '../components/Cover';
import { hapticSnap, hapticTick } from '../components/haptics';
import { getWrapData, type WrapData } from '../data/db';
import { useProfile } from '../data/profile';
import { currentAccount } from '../data/auth';
import { log as appLog } from '../data/applog';

// the foil of the Home bar and of the flood: four colours, repeated, so a slide by two thirds of it has no seam
export const FOIL = ['#B9C7FF', '#E6B8FF', '#FFD9A8', '#B4F3E6', '#B9C7FF', '#E6B8FF', '#FFD9A8'] as const;

// Which year's Wrap is open for viewing: December shows this year, January last year, other months none
export function wrapYear(now = new Date()): number | null {
  const m = now.getMonth();
  return m === 11 ? now.getFullYear() : m === 0 ? now.getFullYear() - 1 : null;
}

// ---------- open / close (a tiny store, like the QR sheet) ----------
type Origin = { x: number; y: number };
let state: { open: boolean; origin: Origin } = { open: false, origin: { x: 0, y: 0 } };
const subs = new Set<() => void>();
const setState = (next: typeof state) => {
  state = next;
  subs.forEach((f) => f());
};
export const openWrap = (origin: Origin) => setState({ open: true, origin });
export const closeWrap = () => state.open && setState({ ...state, open: false });
const useWrapState = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state);

// ---------- Dot look ----------
type Pal = { bg: string; ink: string; up: string; dn: string; t2: string; red: string; well?: string; raise?: string; dark: boolean };
const PalCtx = createContext<Pal>(null as unknown as Pal);
const usePal = () => useContext(PalCtx);
function makePal(dark: boolean): Pal {
  const { colors, look } = skinPalette('dot', dark, '');
  return { bg: colors.bg, ink: colors.text, up: look.up, dn: look.dn, t2: colors.textSecondary, red: colors.accentText, well: look.dnShadow, raise: look.upShadow, dark };
}
const EASE = Easing.bezier(0.23, 1, 0.32, 1);
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const num = (n: number) => Math.round(n).toLocaleString('en-US');

// Dot text: Handjet in its two weights. b = the heavy weight. Sizes are the design's own; the system text size may
// only grow them a little, because every screen is laid out to fit one phone screen
function D({ b, size, color, style, lines, fit, minScale = 0.55, children }: { b?: boolean; size: number; color?: string; style?: TextStyle; lines?: number; fit?: boolean; minScale?: number; children: React.ReactNode }) {
  const p = usePal();
  const custom = fontsLoaded();
  return (
    <RNText
      numberOfLines={lines}
      adjustsFontSizeToFit={fit}
      minimumFontScale={fit ? minScale : undefined}
      maxFontSizeMultiplier={1.1}
      style={[{ color: color ?? p.ink, fontSize: size }, custom ? { fontFamily: b ? 'ZyxDot-Bold' : 'ZyxDot-Regular' } : { fontWeight: b ? '800' : '500' }, style]}
    >
      {children}
    </RNText>
  );
}
const Lab = ({ children, style, lines = 1 }: { children: React.ReactNode; style?: TextStyle; lines?: number }) => {
  const p = usePal();
  return (
    <D b size={19} color={p.t2} lines={lines} style={style}>
      {children}
    </D>
  );
};
// a surface pressed into the page
function Well({ r = 20, style, children }: { r?: number; style?: ViewStyle; children?: React.ReactNode }) {
  const p = usePal();
  return <View style={[{ backgroundColor: p.dn, borderRadius: r, borderCurve: 'circular', boxShadow: p.well }, style]}>{children}</View>;
}
// one block of a screen, rising in after `i` steps
const In = ({ i = 0, style, children, touch }: { i?: number; style?: ViewStyle; children: React.ReactNode; touch?: boolean }) => (
  <Animated.View pointerEvents={touch ? 'box-none' : 'none'} entering={FadeInDown.delay(60 * i).duration(450).easing(EASE)} style={style}>
    {children}
  </Animated.View>
);
// the stretch between the top and the bottom blocks of a screen. Like every block it takes no touches, so a tap
// anywhere on a screen reaches the page-turning layer underneath
const Gap = () => <View pointerEvents="none" style={{ flex: 1, minHeight: 8 }} />;
// a cover. Under the picture sits the name's first letter (or an icon): a song saved with no cover, a cover that
// fails to load and Liked Songs all show that instead of a blank tile
function Pic({ url, size, r, style, name, icon }: { url?: string; size: number; r: number; style?: ViewStyle; name?: string; icon?: React.ComponentProps<typeof Ionicons>['name'] }) {
  const p = usePal();
  const letter = [...(name ?? '').trim()][0]?.toUpperCase();
  return (
    <View style={[{ width: size, height: size, borderRadius: r, borderCurve: 'circular', overflow: 'hidden', backgroundColor: p.up, alignItems: 'center', justifyContent: 'center' }, style]}>
      {icon ? (
        <Ionicons name={icon} size={size * 0.46} color={p.t2} />
      ) : letter ? (
        <D b size={size * 0.56} color={p.t2} style={{ lineHeight: size * 0.62 }}>
          {letter}
        </D>
      ) : null}
      {!!url && <SmartImage url={url} size={Math.max(240, size * 3)} style={StyleSheet.absoluteFill} />}
    </View>
  );
}
function Avatar({ size }: { size: number }) {
  const p = usePal();
  const profile = useProfile();
  return (
    <View style={{ width: size + 6, height: size + 6, borderRadius: (size + 6) / 2, backgroundColor: p.up, boxShadow: p.raise, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: profile.avatarColor, alignItems: 'center', justifyContent: 'center' }}>
        {profile.avatar ? (
          <Image source={{ uri: profile.avatar }} style={StyleSheet.absoluteFill} />
        ) : (
          <RNText style={{ color: '#FFFFFF', fontWeight: '800', fontSize: size * 0.42 }}>{profile.name.slice(0, 1).toUpperCase()}</RNText>
        )}
      </View>
    </View>
  );
}
const handle = () => {
  const a = currentAccount();
  return `@${a?.username || 'you'}`;
};
// a number that counts up once
function CountUp({ to, size, style }: { to: number; size: number; style?: TextStyle }) {
  const reduced = useReducedMotion();
  const [n, setN] = useState(reduced ? to : 0);
  useEffect(() => {
    if (reduced) return setN(to);
    let raf = 0;
    const t0 = Date.now();
    const tick = () => {
      const k = Math.min(1, (Date.now() - t0) / 1300);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, reduced]);
  return (
    <D b size={size} lines={1} fit style={{ lineHeight: size * 0.92, ...style }}>
      {num(n)}
    </D>
  );
}
// barcode: the same bars every time for one seed
function Bars({ seed, height = 38 }: { seed: number; height?: number }) {
  const p = usePal();
  const bars = useMemo(() => {
    let s = seed * 9301 + 49297;
    return Array.from({ length: 44 }, () => {
      s = (s * 9301 + 49297) % 233280;
      const a = s / 233280;
      s = (s * 9301 + 49297) % 233280;
      return { h: 0.35 + 0.65 * a, dim: s / 233280 < 0.22 };
    });
  }, [seed]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height }}>
      {bars.map((b, i) => (
        <View key={i} style={{ flex: 1, height: `${Math.round(b.h * 100)}%`, borderRadius: 1, backgroundColor: p.ink, opacity: b.dim ? 0.35 : 1 }} />
      ))}
    </View>
  );
}
// a row of round dots across the width (the dotted flight line, the ticket's perforation)
function DotLine({ size, gap, color, style }: { size: number; gap: number; color: string; style?: ViewStyle }) {
  const [w, setW] = useState(0);
  const n = w ? Math.max(1, Math.floor((w + gap) / (size + gap))) : 0;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: size }, style]}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
      ))}
    </View>
  );
}
// three letters for an artist, like an airport code
export function artistCode(name: string): string {
  const plain = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd');
  const words = plain.split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (!words.length) return [...name.replace(/\s+/g, '')].slice(0, 2).join('').toUpperCase();
  let code: string;
  if (words.length >= 3) code = words.slice(0, 3).map((w) => w[0]).join('');
  else if (words.length === 2) {
    const a = words[0];
    const mid = [...a.slice(1)].reverse().find((c) => !/[aeiou]/i.test(c)) ?? a[1] ?? '';
    code = a[0] + mid + words[1][0];
  } else {
    const a = words[0];
    const cons = [...a.slice(1)].filter((c) => !/[aeiou]/i.test(c));
    code = (a[0] + (cons.length >= 2 ? cons[0] + cons[cons.length - 1] : a.slice(1, 3))).slice(0, 3);
  }
  return code.toUpperCase();
}
const dur = (s: number) => (s >= 3600 ? `${Math.round(s / 3600)}H` : `${Math.max(1, Math.round(s / 60))}M`);
const durWords = (s: number) => (s >= 3600 ? `${Math.round(s / 3600)} hours` : `${Math.max(1, Math.round(s / 60))} minutes`);
const peakOf = (hours: number[]) => hours.indexOf(Math.max(...hours));
const partOfDay = (h: number) => (h >= 22 || h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening');
const classOf = (h: number) => ({ night: 'Night owl class', morning: 'Early bird class', afternoon: 'Daylight class', evening: 'Sunset class' })[partOfDay(h)];

// ---------- a screen that takes the page turns itself ----------
// The window seat holds three songs: a tap on the right shows the next one before the story moves on, a tap on the
// left the one before. The screen puts its handler in `step`; it returns true when it used the tap.
// after: what comes after this screen, for its hint line. back: the screen is being reached by going back, so it
// opens on its last song
type Turns = { step: { current: ((dir: 1 | -1) => boolean) | null }; back: { current: boolean }; after: 'bags' | 'land' };
const TurnCtx = createContext<Turns>({ step: { current: null }, back: { current: false }, after: 'land' });

// ---------- portrait and landscape ----------
// Upright, a screen is one column. Sideways there is half the height and twice the width, so every screen splits
// into two columns: the headline and the main piece on the left, the detail on the right.
const LandCtx = createContext(false);
const useLand = () => useContext(LandCtx);
// two columns that let touches through (see Gap)
const Split = ({ left, right, ratio = 1 }: { left: React.ReactNode; right: React.ReactNode; ratio?: number }) => (
  <View pointerEvents="box-none" style={{ flex: 1, flexDirection: 'row', gap: 22 }}>
    <View pointerEvents="box-none" style={{ flex: ratio, minWidth: 0 }}>
      {left}
    </View>
    <View pointerEvents="box-none" style={{ flex: 1, minWidth: 0 }}>
      {right}
    </View>
  </View>
);

// a small field of the ticket: a label over a value
function Field({ label, value, name }: { label: string; value: string; name?: boolean }) {
  const p = usePal();
  return (
    <Well r={16} style={{ flex: 1, minWidth: 0, paddingVertical: 7, paddingHorizontal: 12 }}>
      <D size={16} color={p.t2} lines={1}>
        {label}
      </D>
      <D b size={name ? 20 : 24} lines={1} fit={!name} style={{ lineHeight: 26 }}>
        {value}
      </D>
    </Well>
  );
}
// The extras that fill a screen's empty stretch need the height of a tall phone; a short one keeps the plain screen
const useRoomy = () => {
  const land = useLand();
  const { height } = useWindowDimensions();
  return land || height >= 780;
};
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const shortDate = (t: number) => `${MONTHS[new Date(t).getMonth()]} ${String(new Date(t).getDate()).padStart(2, '0')}`;

// ---------- 1 Boarding pass ----------
function Boarding({ d }: { d: WrapData }) {
  const p = usePal();
  const land = useLand();
  const reduced = useReducedMotion();
  const first = d.months[0].month;
  const last = d.months[d.months.length - 1].month;
  const [lineW, setLineW] = useState(0);
  const fly = useSharedValue(0);
  useEffect(() => {
    if (!lineW) return;
    fly.value = reduced ? 1 : withTiming(1, { duration: 4600, easing: Easing.bezier(0.77, 0, 0.175, 1) });
  }, [lineW, reduced, fly]);
  const plane = useAnimatedStyle(() => ({ transform: [{ translateX: (lineW - 14) * fly.value }] }));
  const legs = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <D b size={54} style={{ lineHeight: 52 }}>
        {MONTHS[first]}
      </D>
      <View style={{ flex: 1, height: 14, justifyContent: 'center' }} onLayout={(e) => setLineW(e.nativeEvent.layout.width)}>
        <DotLine size={4} gap={8} color={p.ink} />
        <Animated.View style={[{ position: 'absolute', left: 0, width: 14, height: 14, borderRadius: 7, backgroundColor: p.red }, plane]} />
      </View>
      <D b size={54} style={{ lineHeight: 52 }}>
        {MONTHS[last]}
      </D>
    </View>
  );
  // avatar, then two lines of the ticket: passenger + seat, and the top artist on a line of its own, so the handle
  // and the artist's name both show in full (a very long name takes a second line, then shrinks)
  const who = (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 14 }}>
      <Avatar size={56} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <D size={17} color={p.t2} lines={1}>
              Passenger
            </D>
            <D b size={24} lines={1} fit style={{ lineHeight: 26 }}>
              {handle()}
            </D>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <D size={17} color={p.t2} lines={1}>
              Seat
            </D>
            <D b size={24} lines={1} style={{ lineHeight: 26 }}>
              1A
            </D>
          </View>
        </View>
        <View style={{ marginTop: 8 }}>
          <D size={17} color={p.t2} lines={1}>
            Top artist
          </D>
          <D b size={24} lines={2} fit style={{ lineHeight: 26 }}>
            {d.artists[0]?.artist ?? '—'}
          </D>
        </View>
      </View>
    </View>
  );
  const time = (
    <>
      <Lab>Time in the air</Lab>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 2 }}>
        <CountUp to={d.seconds / 60} size={92} style={{ flexShrink: 1 }} />
        <D b size={19} color={p.t2} style={{ marginBottom: 10 }}>
          MIN
        </D>
      </View>
    </>
  );
  const bag = (
    <Well style={{ padding: 12, paddingHorizontal: 14 }}>
      <Lab>{`In your bag · ${num(d.songs)} songs`}</Lab>
      {d.bag.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
          {d.bag.map((u, i) => (
            <View key={i} style={{ flex: 1, maxWidth: land ? 46 : 64, aspectRatio: 1 }}>
              <View style={[StyleSheet.absoluteFill, { borderRadius: 12, overflow: 'hidden', backgroundColor: p.up }]}>
                <SmartImage url={u} size={160} style={StyleSheet.absoluteFill} />
              </View>
            </View>
          ))}
        </View>
      )}
      <View style={{ marginTop: land ? 10 : 12 }}>
        <Bars seed={11} height={land ? 26 : 38} />
      </View>
    </Well>
  );
  const roomy = useRoomy();
  const fields = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Field label="Flights" value={num(d.plays)} />
      <Field label="Days flown" value={num(d.daysFlown)} />
      <Field label="Gate" value={`${String(peakOf(d.byHour)).padStart(2, '0')}:00`} />
    </View>
  );
  if (land)
    return (
      <Split
        left={
          <>
            <In>
              <Lab>Boarding pass</Lab>
            </In>
            <In i={1} style={{ marginTop: 6 }}>
              <Well r={22} style={{ padding: 16, paddingBottom: 14 }}>
                {legs}
                {who}
              </Well>
            </In>
            <Gap />
            <In i={2}>{fields}</In>
          </>
        }
        right={
          <>
            <In i={2}>{time}</In>
            <Gap />
            <In i={3}>{bag}</In>
          </>
        }
      />
    );
  return (
    <>
      <In>
        <Lab>Boarding pass</Lab>
      </In>
      <In i={1} style={{ marginTop: 8 }}>
        <Well r={22} style={{ paddingTop: 16, paddingBottom: 14, overflow: 'hidden' }}>
          <View style={{ paddingHorizontal: 16 }}>
            {legs}
            {who}
          </View>
          <DotLine size={6} gap={8} color={p.bg} style={{ marginVertical: 12, marginHorizontal: -3 }} />
          <View style={{ paddingHorizontal: 16 }}>{time}</View>
        </Well>
      </In>
      {roomy && (
        <In i={2} style={{ marginTop: 10 }}>
          {fields}
        </In>
      )}
      <Gap />
      <In i={3}>{bag}</In>
    </>
  );
}

// ---------- 2 Your route ----------
// The legs are months for a long year; a year that began a few weeks ago is told by week, or by day (data/db.ts)
function Route({ d }: { d: WrapData }) {
  const p = usePal();
  const land = useLand();
  const legs = d.legs;
  const n = legs.length;
  const byMonth = d.legKind === 'month';
  const max = Math.max(1, ...legs.map((m) => m.seconds));
  const busy = d.busiest >= 0 ? legs[d.busiest] : null;
  const date = (t: number) => new Date(t);
  const longDay = (t: number) => (byMonth ? MONTH_NAMES[date(t).getMonth()] : `${MONTH_NAMES[date(t).getMonth()]} ${date(t).getDate()}`);
  const code = (t: number) => (byMonth ? MONTHS[date(t).getMonth()] : `${MONTHS[date(t).getMonth()]} ${String(date(t).getDate()).padStart(2, '0')}`);
  const title = byMonth && n === 12 ? '12 legs,\none year' : n === 1 ? `One leg,\n${longDay(legs[0].start)}` : `${n} legs since\n${longDay(legs[0].start)}`;
  // sideways twelve rows have to fit half the height
  const rowH = land ? (n > 10 ? 22 : 24) : 26;
  const fs = land && n > 10 ? 18 : 20;
  const head = (
    <>
      <In>
        <Lab>{byMonth ? 'Your route' : d.legKind === 'week' ? 'Your route · week by week' : 'Your route · day by day'}</Lab>
      </In>
      <In i={1} style={{ marginTop: 4 }}>
        <D b size={50} style={{ lineHeight: 44 }} lines={2} fit>
          {title}
        </D>
      </In>
    </>
  );
  const list = (
    <Well style={{ paddingVertical: land ? 8 : 10, paddingHorizontal: 14 }}>
      {legs.map((m, i) => (
        <Animated.View key={m.start} entering={FadeInDown.delay(260 + 70 * i).duration(250)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: rowH }}>
          <D b size={fs} lines={1} style={{ width: byMonth ? 44 : 74 }}>
            {code(m.start)}
          </D>
          {m.seconds > 0 ? <Pic url={m.thumb} name={m.artist} size={rowH - 4} r={6} /> : <View style={{ width: rowH - 4, height: rowH - 4, borderRadius: 6, borderWidth: 1.5, borderColor: p.t2, borderStyle: 'dotted' }} />}
          <D size={fs} lines={1} color={m.seconds > 0 ? p.ink : p.t2} style={{ flex: 1 }}>
            {m.seconds > 0 ? (m.artist ?? '—').toUpperCase() : 'LAYOVER'}
          </D>
          {i === d.busiest && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: p.red }} />}
          <D b size={fs} color={m.seconds > 0 ? p.ink : p.t2}>
            {m.seconds > 0 ? dur(m.seconds) : '—'}
          </D>
        </Animated.View>
      ))}
    </Well>
  );
  const dots = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: n > 1 ? 'space-between' : 'flex-start', height: 34 }}>
      {legs.map((m, i) => {
        const s = m.seconds > 0 ? 8 + 18 * (m.seconds / max) : 5;
        return <View key={m.start} style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: i === d.busiest ? p.red : m.seconds > 0 ? p.ink : p.t2 }} />;
      })}
    </View>
  );
  const foot = busy && n > 1 && <Lab lines={2}>{`Busiest leg: ${d.legKind === 'week' ? 'the week of ' : ''}${longDay(busy.start)}, ${durWords(busy.seconds)}`}</Lab>;
  // which days of the week the flying happens on: shown where a short route leaves the room
  const roomy = useRoomy();
  const wMax = Math.max(1, ...d.byWeekday);
  const wTop = d.byWeekday.indexOf(Math.max(...d.byWeekday));
  const week = (
    <Well style={{ paddingVertical: 10, paddingHorizontal: 14 }}>
      <Lab>Your flying days</Lab>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 46, marginTop: 6 }}>
        {d.byWeekday.map((v, i) => (
          <View key={i} style={{ flex: 1, height: Math.max(4, 46 * (v / wMax)), borderRadius: 5, backgroundColor: i === wTop ? p.red : p.ink, opacity: v > 0 ? 1 : 0.3 }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 3 }}>
        {WEEKDAYS.map((w, i) => (
          <View key={w} style={{ flex: 1, alignItems: 'center' }}>
            <D size={15} color={i === wTop ? p.ink : p.t2} b={i === wTop}>
              {w.slice(0, 2).toUpperCase()}
            </D>
          </View>
        ))}
      </View>
      <D b size={20} lines={1} style={{ marginTop: 4 }}>{`Mostly a ${WEEKDAYS[wTop]} flyer`}</D>
    </Well>
  );
  const showWeek = land ? n <= 6 : roomy && n <= 8;
  if (land)
    return (
      <Split
        left={
          <>
            {head}
            <In i={2} style={{ marginTop: 14 }}>
              {dots}
            </In>
            <Gap />
            <In i={3}>{foot}</In>
          </>
        }
        right={
          <>
            <In i={2}>{list}</In>
            {showWeek && (
              <>
                <Gap />
                <In i={4}>{week}</In>
              </>
            )}
          </>
        }
      />
    );
  return (
    <>
      {head}
      <In i={2} style={{ marginTop: 12 }}>
        {list}
      </In>
      <In i={3} style={{ marginTop: 12 }}>
        {dots}
      </In>
      {showWeek && (
        <In i={4} style={{ marginTop: 12 }}>
          {week}
        </In>
      )}
      <Gap />
      <In i={4}>{foot}</In>
    </>
  );
}

// ---------- 3 Top destinations ----------
function Destinations({ d }: { d: WrapData }) {
  const p = usePal();
  const land = useLand();
  const top = d.artists[0]?.seconds || 1;
  const words = ['One artist', 'Two artists', 'Three artists', 'Four artists', 'Five artists'];
  const DOTS = 12;
  const roomy = useRoomy();
  const head = (
    <>
      <In>
        <Lab>Top destinations</Lab>
      </In>
      <In i={1} style={{ marginTop: 4 }}>
        <D b size={50} style={{ lineHeight: 44 }}>
          {'Where you kept\nlanding'}
        </D>
      </In>
    </>
  );
  // sideways five rows share half the height: a smaller picture and a tighter row
  const pic = land ? 38 : 50;
  const rows = (
    <View pointerEvents="none" style={{ marginTop: land ? -6 : 5 }}>
      {d.artists.map((a, i) => {
        const f = Math.max(1, Math.round((a.seconds / top) * DOTS));
        return (
          <In key={a.artist} i={2 + i} style={{ marginTop: land ? 6 : 9 }}>
            <Well r={18} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: land ? 6 : 9, paddingHorizontal: 12 }}>
              <Pic url={a.thumb} name={a.artist} size={pic} r={pic / 2} />
              <D b size={land ? 26 : 32} style={{ width: land ? 50 : 58, lineHeight: land ? 28 : 32 }} lines={1} fit>
                {artistCode(a.artist)}
              </D>
              <View style={{ flex: 1, minWidth: 0 }}>
                {/* the name has the whole line (it shrinks a little before it is cut); the minutes sit beside the dots */}
                <D b size={land ? 20 : 22} lines={1} fit minScale={0.75} style={{ lineHeight: land ? 22 : 24 }}>
                  {a.artist}
                </D>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: land ? 1 : 3 }}>
                  <View style={{ flex: 1, flexDirection: 'row', gap: 3, overflow: 'hidden' }}>
                    {Array.from({ length: DOTS }, (_, j) => (
                      <View key={j} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: j < f ? (i === 0 ? p.red : p.ink) : p.up }} />
                    ))}
                  </View>
                  <D size={18} color={p.t2} style={{ lineHeight: 20 }}>{`${num(a.seconds / 60)} min`}</D>
                </View>
              </View>
            </Well>
          </In>
        );
      })}
    </View>
  );
  const foot = <Lab lines={2}>{`${words[d.artists.length - 1] ?? 'Your artists'}, ${Math.round(d.artistShare * 100)}% of your air time`}</Lab>;
  // the artists ranked 6 to 10, and how many there were in all
  const also = roomy && d.moreArtists.length > 0 && (
    <Well r={18} style={{ paddingVertical: 9, paddingHorizontal: 14 }}>
      <Lab>{`Also on the route · ${num(d.artistCount)} artists in all`}</Lab>
      <D b size={20} lines={2} style={{ lineHeight: 23, marginTop: 2 }}>
        {d.moreArtists.join('  ·  ')}
      </D>
    </Well>
  );
  if (land)
    return (
      <Split
        ratio={0.8}
        left={
          <>
            {head}
            <Gap />
            {also && <In i={7}>{also}</In>}
            <In i={8} style={{ marginTop: 8 }}>
              {foot}
            </In>
          </>
        }
        right={rows}
      />
    );
  return (
    <>
      {head}
      {rows}
      {also && (
        <In i={7} style={{ marginTop: 10 }}>
          {also}
        </In>
      )}
      <Gap />
      <In i={8}>{foot}</In>
    </>
  );
}

// ---------- 4 Most flown route ----------
function MostFlown({ d }: { d: WrapData }) {
  const p = usePal();
  const land = useLand();
  const roomy = useRoomy();
  const song = d.topSongs[0];
  if (!song) return null;
  const hours = d.topSongHours;
  const max = Math.max(1, ...hours);
  const peak = peakOf(hours);
  const clockRow = (from: number) => (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', height: 24 }}>
        {hours.slice(from, from + 12).map((h, i) => {
          const s = 5 + 15 * (h / max);
          return (
            <View key={i} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: from + i === peak && h > 0 ? p.red : p.ink, opacity: h > 0 ? 1 : 0.3 }} />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {Array.from({ length: 12 }, (_, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <D size={14} color={p.t2}>
              {i % 2 === 0 ? String(from + i).padStart(2, '0') : ' '}
            </D>
          </View>
        ))}
      </View>
    </>
  );
  const lists = d.topSongLists;
  const count = ['', 'one', 'two', 'three'][lists.length];
  const when = partOfDay(peak);
  const songRow = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ borderRadius: 20, boxShadow: p.raise }}>
        <Pic url={song.track.thumb} name={song.track.title} size={96} r={20} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {!!song.track.artist && <Lab>{song.track.artist}</Lab>}
        <D b size={46} lines={2} fit style={{ lineHeight: 42 }}>
          {song.track.title}
        </D>
      </View>
    </View>
  );
  const flights = (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
      <CountUp to={song.plays} size={92} />
      <D b size={19} color={p.t2} style={{ marginBottom: 10 }}>
        {song.plays === 1 ? 'FLIGHT' : 'FLIGHTS'}
      </D>
    </View>
  );
  // sideways the playlists are a row of small covers with their names beside the clock's column
  const onBoard = lists.length > 0 && (
    <>
      <Lab>{lists.length === 1 ? 'On board in one of your playlists' : `On board in ${count} of your playlists`}</Lab>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
        {lists.map((l, i) => (
          <View key={i} style={{ flex: 1, maxWidth: land ? 78 : 124 }}>
            <View style={{ width: '100%', aspectRatio: 1, borderRadius: 14, boxShadow: p.raise }}>
              <View style={[StyleSheet.absoluteFill, { borderRadius: 14, overflow: 'hidden', backgroundColor: p.up }]}>{!!l.thumb && <SmartImage url={l.thumb} size={260} style={StyleSheet.absoluteFill} />}</View>
            </View>
            <D size={17} lines={1} style={{ marginTop: 5 }}>
              {l.title}
            </D>
          </View>
        ))}
      </View>
    </>
  );
  const clock = (
    <Well style={{ padding: land ? 10 : 12, paddingHorizontal: 14 }}>
      <Lab>When you played it · 24 hours</Lab>
      <View style={{ marginTop: land ? 2 : 6 }}>{clockRow(0)}</View>
      <View style={{ marginTop: land ? 0 : 4 }}>{clockRow(12)}</View>
      <D b size={land ? 20 : 22} style={{ marginTop: land ? 4 : 8 }} lines={2}>
        {`Mostly ${when === 'night' ? 'a night' : when === 'morning' ? 'a morning' : when === 'afternoon' ? 'an afternoon' : 'an evening'} flight: peak at ${String(peak).padStart(2, '0')}:00`}
      </D>
    </Well>
  );
  const span = d.topSongSpan;
  const log = roomy && span && (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Field label="First flight" value={shortDate(span.first)} />
      <Field label="Latest" value={shortDate(span.last)} />
      <Field label="In the air" value={`${num(Math.max(1, span.seconds / 60))} min`} />
    </View>
  );
  if (land)
    return (
      <Split
        left={
          <>
            <In>
              <Lab>Most flown route</Lab>
            </In>
            <In i={1} style={{ marginTop: 8 }}>
              {songRow}
            </In>
            {log && (
              <In i={2} style={{ marginTop: 10 }}>
                {log}
              </In>
            )}
            <Gap />
            <In i={2}>{flights}</In>
          </>
        }
        right={
          <>
            {onBoard && <In i={3}>{onBoard}</In>}
            <Gap />
            <In i={4}>{clock}</In>
          </>
        }
      />
    );
  return (
    <>
      <In>
        <Lab>Most flown route</Lab>
      </In>
      <In i={1} style={{ marginTop: 8 }}>
        {songRow}
      </In>
      <In i={2} style={{ marginTop: 10 }}>
        {flights}
      </In>
      {onBoard && (
        <In i={3} style={{ marginTop: 8 }}>
          {onBoard}
        </In>
      )}
      {log && (
        <In i={4} style={{ marginTop: 10 }}>
          {log}
        </In>
      )}
      <Gap />
      <In i={4}>{clock}</In>
    </>
  );
}

// ---------- 5 Window seat ----------
// The hint next to the window: an arrow that taps three frames (rest, pressed, pressed with sparks). Gone after the
// first touch on the window
function TapHint({ color }: { color: string }) {
  const reduced = useReducedMotion();
  const [f, setF] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const wait = [680, 250, 270, 300];
    const frame = [0, 1, 2, 0];
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    const step = () => {
      i = (i + 1) % 4;
      setF(frame[i]);
      t = setTimeout(step, wait[i]);
    };
    t = setTimeout(step, wait[0]);
    return () => clearTimeout(t);
  }, [reduced]);
  const spark = (x: number, y: number, w: number, h: number, rot = 0) => <View style={{ position: 'absolute', left: x, top: y, width: w, height: h, backgroundColor: color, transform: [{ rotate: `${rot}deg` }] }} />;
  return (
    <View pointerEvents="none" style={{ width: 44, height: 44, transform: f ? [{ translateX: -6 }, { translateY: -6 }, { scale: 0.86 }] : undefined }}>
      <Svg width={44} height={44} viewBox="0 0 24 24">
        <Path d="M5 5 L21 11 L13 14 L10 21.5 Z" fill={color} stroke={color} strokeWidth={3} strokeLinejoin="round" />
      </Svg>
      {f === 2 && (
        <>
          {spark(-8, 6, 9, 3, 28)}
          {spark(5, -8, 3, 9, -28)}
          {spark(-5, -3, 3, 3)}
          {spark(-2, -6, 3, 3)}
          {spark(-8, -6, 3, 3)}
          {spark(11, -6, 3, 3)}
          {spark(14, -9, 3, 3)}
          {spark(-9, 13, 8, 3, -20)}
          {spark(16, -1, 8, 3, -25)}
        </>
      )}
    </View>
  );
}
const SHADE_OPEN = -0.86; // how far up the shade rests, as a part of the window's height
function WindowSeat({ d }: { d: WrapData }) {
  const p = usePal();
  const reduced = useReducedMotion();
  const songs = d.topSongs;
  const turns = useContext(TurnCtx);
  const [k, setK] = useState(() => (turns.back.current ? Math.max(0, songs.length - 1) : 0));
  const [hint, setHint] = useState(true);
  const land = useLand();
  const roomy = useRoomy();
  const win = useWindowDimensions();
  // upright the window is 62% of the width; sideways it is as tall as the half-height screen allows
  const frameW = land ? Math.min(230, ((win.height - 110) * 3) / 4 + 26) : Math.min(260, (win.width - 36) * 0.62);
  const innerW = frameW - 26;
  const innerH = (innerW * 4) / 3;
  const pos = useSharedValue(0); // 0 = shade closed, SHADE_OPEN = up
  const start = useSharedValue(0);
  const busy = useSharedValue(false);
  const drift = useSharedValue(0);
  useEffect(() => {
    pos.value = withDelay(350, withTiming(SHADE_OPEN, { duration: 700, easing: EASE }));
    if (!reduced) drift.value = withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.ease) });
    return () => {
      cancelAnimation(pos);
      cancelAnimation(drift);
    };
  }, [pos, drift, reduced]);
  const nextSong = useCallback(() => {
    hapticSnap();
    setK((x) => (x + 1) % Math.max(1, songs.length));
  }, [songs.length]);
  const touched = useCallback(() => setHint(false), []);
  // a tap on the page's right or left side: the next or the previous of the three, behind the shade like a pull.
  // At the last one (or the first, going back) the tap is not used and the story turns the page
  const kRef = useRef(0);
  kRef.current = k;
  const showSong = useCallback((n: number) => {
    hapticSnap();
    setK(n);
  }, []);
  useEffect(() => {
    turns.step.current = (dir) => {
      const n = songs.length;
      const to = (kRef.current % Math.max(1, n)) + dir;
      if (to < 0 || to > n - 1) return false;
      setHint(false);
      if (busy.value) return true;
      busy.value = true;
      pos.value = withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }, (done) => {
        if (!done) {
          busy.value = false;
          return;
        }
        scheduleOnRN(showSong, to);
        pos.value = withDelay(220, withTiming(SHADE_OPEN, { duration: 520, easing: EASE }, () => (busy.value = false)));
      });
      return true;
    };
    return () => {
      turns.step.current = null;
    };
  }, [turns, songs.length, busy, pos, showSong]);
  // close the shade, change the view behind it, open again
  const cycle = () => {
    'worklet';
    if (busy.value) return;
    busy.value = true;
    pos.value = withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }, (done) => {
      if (!done) {
        busy.value = false;
        return;
      }
      scheduleOnRN(nextSong);
      pos.value = withDelay(220, withTiming(SHADE_OPEN, { duration: 520, easing: EASE }, () => (busy.value = false)));
    });
  };
  const gesture = useMemo(() => {
    const tap = Gesture.Tap().onStart(() => {
      scheduleOnRN(touched);
      cycle();
    });
    const pan = Gesture.Pan()
      .activeOffsetY([-8, 8])
      .onStart(() => {
        scheduleOnRN(touched);
        start.value = pos.value;
      })
      .onUpdate((e) => {
        if (busy.value) return;
        pos.value = Math.min(0, Math.max(SHADE_OPEN, start.value + e.translationY / innerH));
      })
      .onEnd((e) => {
        if (busy.value) return;
        // pulled most of the way down, or flicked down: the next song
        if (pos.value > SHADE_OPEN * 0.5 || e.velocityY > 600) cycle();
        else pos.value = withTiming(SHADE_OPEN, { duration: 260, easing: EASE });
      });
    return Gesture.Exclusive(pan, tap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [innerH, touched, nextSong]);
  const shade = useAnimatedStyle(() => ({ transform: [{ translateY: pos.value * innerH }] }));
  const view = useAnimatedStyle(() => ({ transform: [{ translateX: innerW * 0.08 * (drift.value - 0.5) }, { translateY: innerH * 0.06 * (drift.value - 0.5) }] }));
  const song = songs[k % Math.max(1, songs.length)];
  if (!song) return null;
  const head = (
    <>
      <In>
        <Lab>Window seat</Lab>
      </In>
      <In i={1} style={{ marginTop: 4 }}>
        <D b size={50} style={{ lineHeight: 44 }}>
          {'One last look\noutside'}
        </D>
      </In>
    </>
  );
  const frame = (
        <View style={{ width: frameW }}>
          <View style={{ width: frameW, padding: 13, borderRadius: 92, borderCurve: 'circular', backgroundColor: p.up, boxShadow: p.raise }}>
            <GestureDetector gesture={gesture}>
              <View accessibilityRole="button" accessibilityLabel="Pull the shade for the next song" style={{ width: innerW, height: innerH, borderRadius: 80, borderCurve: 'circular', overflow: 'hidden', backgroundColor: '#222222' }}>
                <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: '-12%', top: '-12%', width: '124%', height: '124%' }, view]}>
                  {!!song.track.thumb && <SmartImage url={song.track.thumb} size={600} style={StyleSheet.absoluteFill} />}
                </Animated.View>
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 80, boxShadow: 'inset 0px 5px 14px rgba(0,0,0,0.5)' }]} />
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#E8E8E5', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 12, boxShadow: '0px 8px 16px rgba(0,0,0,0.3)' }, shade]}>
                  {Array.from({ length: Math.max(0, Math.floor((innerH - 30) / 12)) }, (_, i) => (
                    <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: i * 12 + 11, height: 1, backgroundColor: '#D9D9D5' }} />
                  ))}
                  <View style={{ width: 62, height: 12, borderRadius: 6, backgroundColor: '#FBFBFA', boxShadow: '0px 1px 2px rgba(0,0,0,0.2)' }} />
                </Animated.View>
              </View>
            </GestureDetector>
          </View>
          {hint && (
            <View pointerEvents="none" style={{ position: 'absolute', left: frameW + 6, bottom: 0 }}>
              <TapHint color={p.ink} />
            </View>
          )}
        </View>
  );
  const caption = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: p.red }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <D b size={42} lines={1} fit style={{ lineHeight: 42 }}>
          {song.track.title}
        </D>
        <Lab>{[song.track.artist, `${num(song.plays)} ${song.plays === 1 ? 'flight' : 'flights'}`].filter(Boolean).join(' · ')}</Lab>
      </View>
      <Lab>{`${(k % songs.length) + 1}/${songs.length}`}</Lab>
    </View>
  );
  const lastOne = k % songs.length === songs.length - 1;
  const tip = !lastOne ? 'Tap right for the next view' : turns.after === 'bags' ? 'Tap right for baggage claim' : 'Tap right to land';
  // the log of the song in the window: its place in the year, the time on it, its latest play. It changes with the view
  const at = k % songs.length;
  const picks = roomy && (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Field label="Rank" value={`#${at + 1}`} />
      <Field label="In the air" value={`${num(Math.max(1, song.seconds / 60))} min`} />
      <Field label="Latest" value={shortDate(song.last)} />
    </View>
  );
  if (land)
    return (
      <Split
        left={
          <>
            {head}
            <In i={3} style={{ marginTop: 16 }}>
              {caption}
            </In>
            {picks && (
              <In i={4} style={{ marginTop: 10 }}>
                {picks}
              </In>
            )}
            <Gap />
            <In i={4}>
              <Lab lines={2}>{tip}</Lab>
            </In>
          </>
        }
        right={
          <In i={2} touch style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            {frame}
          </In>
        }
      />
    );
  return (
    <>
      {head}
      <In i={2} touch style={{ marginTop: 14, alignItems: 'center' }}>
        {frame}
      </In>
      <In i={3} style={{ marginTop: 14 }}>
        {caption}
      </In>
      {picks && (
        <In i={4} style={{ marginTop: 12 }}>
          {picks}
        </In>
      )}
      <Gap />
      <In i={4}>
        <Lab lines={2} style={{ textAlign: 'center' }}>
          {tip}
        </Lab>
      </In>
    </>
  );
}

// ---------- 6 Baggage claim ----------
// The three playlists played most, as luggage tags: a raised card with a punched hole, a little askew, a big number.
// Comes up from below when the window seat is left (Story), so it reads as the floor under the cabin
function Baggage({ d }: { d: WrapData }) {
  const p = usePal();
  const land = useLand();
  const bags = d.playlists;
  const tilt = [-2, 1.5, -1];
  const pic = land ? 50 : 72;
  const head = (
    <>
      <In>
        <Lab>Baggage claim</Lab>
      </In>
      <In i={1} style={{ marginTop: 4 }}>
        <D b size={50} style={{ lineHeight: 44 }}>
          {'What you\ncarried'}
        </D>
      </In>
    </>
  );
  const tags = (
    <View pointerEvents="none">
      {bags.map((b, i) => (
        <In key={i} i={2 + i} style={{ marginTop: i ? (land ? 9 : 16) : 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: p.up, boxShadow: p.raise, borderTopLeftRadius: 60, borderBottomLeftRadius: 60, borderTopRightRadius: 20, borderBottomRightRadius: 20, borderCurve: 'circular', paddingVertical: land ? 8 : 13, paddingLeft: 16, paddingRight: 18, transform: [{ rotate: `${tilt[i] ?? 0}deg` }] }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: p.bg, boxShadow: p.well }} />
            <Pic url={b.thumb} icon={b.liked ? 'heart' : 'musical-notes'} size={pic} r={14} style={{ backgroundColor: p.dn }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <D size={16} color={p.t2} lines={1}>{`BAG 0${i + 1} · ZYX AIR`}</D>
              <D b size={land ? 24 : 28} lines={1} fit minScale={0.7} style={{ lineHeight: land ? 26 : 30 }}>
                {b.title}
              </D>
              <D size={18} color={p.t2} lines={1}>{`${num(b.plays)} ${b.plays === 1 ? 'flight' : 'flights'} · ${durWords(b.seconds)}`}</D>
            </View>
            <D b size={land ? 50 : 68} color={i === 0 ? p.red : p.ink} style={{ lineHeight: land ? 48 : 64 }}>
              {String(i + 1)}
            </D>
          </View>
        </In>
      ))}
    </View>
  );
  // the belt the bags come out on
  const belt = (
    <Well r={13} style={{ height: 26, justifyContent: 'center', paddingHorizontal: 12 }}>
      <DotLine size={6} gap={10} color={p.bg} />
    </Well>
  );
  const foot = <Lab lines={2}>{`${['One bag', 'Two bags', 'Three bags'][bags.length - 1] ?? 'Your bags'}, ${Math.round(d.playlistShare * 100)}% of your flights`}</Lab>;
  if (land)
    return (
      <Split
        ratio={0.75}
        left={
          <>
            {head}
            <Gap />
            <In i={5}>{belt}</In>
            <In i={6} style={{ marginTop: 8 }}>
              {foot}
            </In>
          </>
        }
        right={
          <View pointerEvents="none" style={{ flex: 1, justifyContent: 'center' }}>
            {tags}
          </View>
        }
      />
    );
  return (
    <>
      {head}
      <View pointerEvents="none" style={{ marginTop: 18 }}>
        {tags}
      </View>
      <In i={5} style={{ marginTop: 22 }}>
        {belt}
      </In>
      <Gap />
      <In i={6}>{foot}</In>
    </>
  );
}

// ---------- 7 Landed ----------
function Landed({ d }: { d: WrapData }) {
  const p = usePal();
  const land = useLand();
  // numbers shrink to fit their tile; a name keeps its size and may take two lines
  const stat = (label: string, value: string, name = false) => (
    <Well r={18} style={{ flex: 1, paddingVertical: land ? 7 : 10, paddingHorizontal: 14 }}>
      <D size={17} color={p.t2} lines={1}>
        {label}
      </D>
      <D b size={name ? 21 : 28} lines={name ? 2 : 1} fit={!name} style={{ lineHeight: name ? 22 : land ? 28 : 30 }}>
        {value}
      </D>
    </Well>
  );
  const roomy = useRoomy();
  const more = roomy && (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {stat('Top song', d.topSongs[0]?.track.title ?? '—', true)}
      {stat('Days flown', num(d.daysFlown))}
    </View>
  );
  const stampSize = land ? 104 : 124;
  const who = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Avatar size={land ? 64 : 84} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <D b size={30} lines={1} fit>
          {handle()}
        </D>
        <Lab lines={2}>{classOf(peakOf(d.byHour))}</Lab>
      </View>
      <Animated.View entering={FadeIn.delay(520).duration(220)} style={{ width: stampSize, height: stampSize, borderRadius: stampSize / 2, borderWidth: 4, borderStyle: 'dotted', borderColor: p.red, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-12deg' }] }}>
        <D b size={land ? 17 : 20} color={p.red} style={{ lineHeight: land ? 17 : 20 }}>
          ZYX AIR
        </D>
        <D b size={land ? 34 : 40} color={p.red} style={{ lineHeight: land ? 32 : 38 }}>
          {String(d.year)}
        </D>
        <D b size={land ? 17 : 20} color={p.red} style={{ lineHeight: land ? 17 : 20 }}>
          ARRIVED
        </D>
      </Animated.View>
    </View>
  );
  const playlist = d.playlist && (
    <Well r={18} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: land ? 7 : 9, paddingHorizontal: 12 }}>
      <Pic url={d.playlist.thumb} icon={d.playlist.liked ? 'heart' : 'musical-notes'} size={land ? 46 : 56} r={12} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <D size={17} color={p.t2} lines={1}>
          Most played playlist
        </D>
        <D b size={26} lines={1}>
          {d.playlist.title}
        </D>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <D size={17} color={p.t2}>
          Plays
        </D>
        <D b size={26}>{num(d.playlist.plays)}</D>
      </View>
    </Well>
  );
  const bye = (
    <Well style={{ padding: land ? 10 : 12, paddingHorizontal: 14 }}>
      <Bars seed={23} height={land ? 22 : 38} />
      <D b size={22} style={{ marginTop: land ? 4 : 8 }}>
        See you on the next flight.
      </D>
    </Well>
  );
  if (land)
    return (
      <Split
        left={
          <>
            <In>
              <Lab>Arrival</Lab>
            </In>
            <In i={1}>
              <D b size={84} lines={1} fit style={{ lineHeight: 72 }}>
                LANDED
              </D>
            </In>
            <In i={2} style={{ marginTop: 6 }}>
              {who}
            </In>
            <Gap />
            <In i={6}>{bye}</In>
          </>
        }
        right={
          <>
            <In i={3} style={{ flexDirection: 'row', gap: 10 }}>
              {stat('Minutes', num(d.seconds / 60))}
              {stat('Songs', num(d.songs))}
            </In>
            <In i={4} style={{ marginTop: 10, flexDirection: 'row', gap: 10 }}>
              {stat('Top artist', d.artists[0]?.artist ?? '—', true)}
              {stat('Longest streak', `${d.streak} ${d.streak === 1 ? 'day' : 'days'}`)}
            </In>
            {more && (
              <In i={5} style={{ marginTop: 10 }}>
                {more}
              </In>
            )}
            {playlist && (
              <In i={5} style={{ marginTop: 10 }}>
                {playlist}
              </In>
            )}
          </>
        }
      />
    );
  return (
    <>
      <In>
        <Lab>Arrival</Lab>
      </In>
      <In i={1}>
        <D b size={96} lines={1} fit style={{ lineHeight: 84, marginTop: 2 }}>
          LANDED
        </D>
      </In>
      <In i={2} style={{ marginTop: 10 }}>
        {who}
      </In>
      <In i={3} style={{ marginTop: 14, flexDirection: 'row', gap: 10 }}>
        {stat('Minutes', num(d.seconds / 60))}
        {stat('Songs', num(d.songs))}
      </In>
      <In i={4} style={{ marginTop: 10, flexDirection: 'row', gap: 10 }}>
        {stat('Top artist', d.artists[0]?.artist ?? '—', true)}
        {stat('Longest streak', `${d.streak} ${d.streak === 1 ? 'day' : 'days'}`)}
      </In>
      {more && (
        <In i={5} style={{ marginTop: 10 }}>
          {more}
        </In>
      )}
      {playlist && (
        <In i={5} style={{ marginTop: 10 }}>
          {playlist}
        </In>
      )}
      <Gap />
      <In i={6}>{bye}</In>
    </>
  );
}

// ---------- the story ----------
type ScreenC = (props: { d: WrapData }) => React.ReactNode;
const AUTO_MS = 8000;
// screens that wait for a tap; the others move on by themselves
const MANUAL = new Set<ScreenC>([WindowSeat, Landed]);

function Story({ d, onClose }: { d: WrapData; onClose: () => void }) {
  const p = usePal();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  // the baggage claim needs a playlist that was played
  const SCREENS = useMemo<ScreenC[]>(() => [Boarding, Route, Destinations, MostFlown, WindowSeat, ...(d.playlists.length ? [Baggage] : []), Landed], [d]);
  const [i, setI] = useState(0);
  // how the screen changes: 'up' = the old one leaves upward and the new one rises from below (window seat to
  // baggage claim), 'down' the way back; null = the plain change
  const [via, setVia] = useState<'up' | 'down' | null>(null);
  const win = useWindowDimensions();
  const land = win.width > win.height;
  const [w, setW] = useState(win.width);
  const prog = useSharedValue(0);
  const step = useRef<((dir: 1 | -1) => boolean) | null>(null);
  const back = useRef(false);
  const turns = useMemo<Turns>(() => ({ step, back, after: d.playlists.length ? 'bags' : 'land' }), [d]);
  const go = useCallback(
    (dir: 1 | -1) => {
      if (step.current?.(dir)) return; // the screen used the tap itself
      const to = Math.max(0, i + dir);
      if (to === i) return;
      if (to > SCREENS.length - 1) return onClose();
      hapticTick();
      const slide = SCREENS[i] === WindowSeat && SCREENS[to] === Baggage ? 'up' : SCREENS[i] === Baggage && SCREENS[to] === WindowSeat ? 'down' : null;
      back.current = dir < 0;
      // the leaving screen has to be drawn once with its way out before it goes
      setVia(slide);
      requestAnimationFrame(() => setI(to));
    },
    [i, SCREENS, onClose]
  );
  const auto = useCallback(() => {
    back.current = false;
    setVia(null);
    requestAnimationFrame(() => setI((x) => Math.min(SCREENS.length - 1, x + 1)));
  }, [SCREENS]);
  useEffect(() => {
    cancelAnimation(prog);
    prog.value = 0;
    if (!MANUAL.has(SCREENS[i]) && !reduced) {
      prog.value = withTiming(1, { duration: AUTO_MS, easing: Easing.linear }, (done) => {
        if (done) scheduleOnRN(auto);
      });
    } else prog.value = 1;
    return () => cancelAnimation(prog);
  }, [i, reduced, prog, auto, SCREENS]);
  const fill = useAnimatedStyle(() => ({ width: `${prog.value * 100}%` }));
  const Screen = SCREENS[i];
  const padL = Math.max(insets.left, 18);
  const padR = Math.max(insets.right, 18);
  const bars = (
    <View style={{ flexDirection: 'row', gap: 5 }}>
      {SCREENS.map((_, j) => (
        <View key={j} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: p.dn, boxShadow: p.well, overflow: 'hidden' }}>
          {j < i ? <View style={{ flex: 1, backgroundColor: p.ink, borderRadius: 3 }} /> : j === i ? <Animated.View style={[{ height: '100%', backgroundColor: p.ink, borderRadius: 3 }, fill]} /> : null}
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {/* under everything: tap the left third to go back, anywhere else to go on */}
      <Pressable accessibilityRole="button" accessibilityLabel="Next" style={StyleSheet.absoluteFill} onPress={(e) => go(e.nativeEvent.pageX < w * 0.3 ? -1 : 1)} />
      {/* sideways: the notch and the home bar are on the sides and the bottom; the six bars and the title share one row */}
      <View pointerEvents="box-none" style={{ flex: 1, paddingTop: insets.top + (land ? 6 : 8), paddingBottom: Math.max(insets.bottom, land ? 10 : 14) + (land ? 2 : 6), paddingLeft: padL, paddingRight: padR }}>
        {!land && <View pointerEvents="none">{bars}</View>}
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', marginTop: land ? 0 : 8, height: 36, gap: land ? 14 : 0 }}>
          <View pointerEvents="none" style={land ? undefined : { flex: 1 }}>
            <D b size={19}>ZYX AIR · WRAP</D>
          </View>
          {land && (
            <View pointerEvents="none" style={{ flex: 1 }}>
              {bars}
            </View>
          )}
          <View pointerEvents="none">
            <Lab>{`FLIGHT ${d.year}`}</Lab>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={{ marginLeft: land ? 0 : 10, width: 36, height: 36, borderRadius: 18, backgroundColor: p.dn, boxShadow: p.well, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={20} color={p.ink} />
          </Pressable>
        </View>
        <LandCtx.Provider value={land}>
          <TurnCtx.Provider value={turns}>
            {/* clipped, so a screen that slides away does not pass over the bars above. The clip reaches the edges
                of the display, so shadows and tilted cards are not cut at the page margin */}
            <View pointerEvents="box-none" style={{ flex: 1, marginTop: land ? 6 : 10, marginLeft: -padL, marginRight: -padR, paddingLeft: padL, paddingRight: padR, overflow: 'hidden' }}>
              <Animated.View
                key={`${i}${land ? 'l' : 'p'}`}
                pointerEvents="box-none"
                entering={via === 'up' ? SlideInDown.duration(480).easing(EASE) : via === 'down' ? SlideInUp.duration(480).easing(EASE) : undefined}
                exiting={via === 'up' ? SlideOutUp.duration(420).easing(EASE) : via === 'down' ? SlideOutDown.duration(420).easing(EASE) : undefined}
                style={{ flex: 1 }}
              >
                <Screen d={d} />
              </Animated.View>
            </View>
          </TurnCtx.Provider>
        </LandCtx.Provider>
      </View>
    </View>
  );
}

// Sits last in App.tsx, over the docks and the player. Nothing is mounted while the Wrap is closed
export function WrapHost() {
  const { open, origin } = useWrapState();
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const dark = theme.style === 'dot' ? theme.dot.dark : theme.colors.glassTint === 'dark';
  const pal = useMemo(() => makePal(dark), [dark]);
  const [data, setData] = useState<WrapData | null>(null);
  const [shown, setShown] = useState(false); // the story is mounted (under the flood)
  const flood = useSharedValue(0); // 0..1 the foil circle grows from the bar
  const veil = useSharedValue(0); // opacity of the flood layer
  const out = useSharedValue(1); // opacity of the whole Wrap while it closes
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const win = useWindowDimensions();

  useEffect(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (!open) return;
    out.value = 1;
    setShown(false);
    if (reduced) {
      veil.value = 0;
      flood.value = 1;
    } else {
      veil.value = 1;
      flood.value = 0;
      flood.value = withTiming(1, { duration: 560, easing: EASE });
    }
    // read the year once the flood is on its way (the query runs on the JS thread; the flood does not)
    timers.current.push(
      setTimeout(
        () => {
          const year = wrapYear() ?? new Date().getFullYear();
          const d = getWrapData(year);
          if (!d || !d.topSongs.length || !d.artists.length) {
            appLog('ui', `wrap ${year}: not enough history to draw`);
            closeWrap();
            return;
          }
          appLog('ui', `wrap ${year} opened: ${Math.round(d.seconds / 60)} min, ${d.songs} songs, ${d.months.length} months`);
          setData(d);
        },
        reduced ? 0 : 120
      ),
      setTimeout(() => setShown(true), reduced ? 0 : 900),
      setTimeout(() => (veil.value = withTiming(0, { duration: 620, easing: Easing.out(Easing.quad) })), reduced ? 0 : 1000)
    );
    return () => timers.current.forEach(clearTimeout);
  }, [open, reduced, flood, veil, out]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (open) return setMounted(true);
    if (!mounted) return;
    const gone = () => {
      setMounted(false);
      setData(null);
      setShown(false);
    };
    out.value = withTiming(0, { duration: 220, easing: Easing.out(Easing.quad) }, (done) => {
      if (done) scheduleOnRN(gone);
    });
  }, [open, mounted, out]);

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => (closeWrap(), true));
    return () => sub.remove();
  }, [open]);

  // a circle big enough to reach the farthest corner from the bar
  const R = Math.hypot(Math.max(origin.x, win.width - origin.x), Math.max(origin.y, win.height - origin.y)) + 8;
  const circle = useAnimatedStyle(() => ({ transform: [{ scale: 0.04 + 0.96 * flood.value }] }));
  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.value }));
  const outStyle = useAnimatedStyle(() => ({ opacity: out.value }));
  const mark = useAnimatedStyle(() => ({ opacity: Math.max(0, (flood.value - 0.45) / 0.55), transform: [{ translateY: 10 * (1 - flood.value) }] }));

  if (!mounted) return null;
  return (
    <PalCtx.Provider value={pal}>
      <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 50 }, outStyle]}>
        {shown && data && (
          <>
            <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
            <Story d={data} onClose={closeWrap} />
          </>
        )}
        <Animated.View pointerEvents={shown ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, veilStyle]}>
          <Animated.View style={[{ position: 'absolute', left: origin.x - R, top: origin.y - R, width: R * 2, height: R * 2, borderRadius: R, overflow: 'hidden' }, circle]}>
            <LinearGradient colors={FOIL} start={{ x: 0.1, y: 0.2 }} end={{ x: 0.9, y: 0.8 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, mark]}>
            <D b size={22} color="#16131F">
              ZYX AIR
            </D>
            <D b size={56} color="#16131F" style={{ lineHeight: 54 }}>
              {`WRAP ${wrapYear() ?? new Date().getFullYear()}`}
            </D>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </PalCtx.Provider>
  );
}
