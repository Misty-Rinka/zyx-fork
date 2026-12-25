// Language flags drawn by the app (SVG), so an OEM that hides flag emoji for regional rules still shows them.
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Polygon, Rect } from 'react-native-svg';
import type { Language } from '../i18n/strings';

const W = 28;
const H = 20;

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ width: 36, alignItems: 'center' }}>
      <View style={{ width: W, height: H, borderRadius: 3, overflow: 'hidden', borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.18)' }}>
        <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          {children}
        </Svg>
      </View>
    </View>
  );
}

function Uk() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#012169" />
      <Path d="M0 0 L28 20 M28 0 L0 20" stroke="#FFFFFF" strokeWidth={4} />
      <Path d="M0 0 L28 20" stroke="#C8102E" strokeWidth={1.6} />
      <Path d="M28 0 L0 20" stroke="#C8102E" strokeWidth={1.6} />
      <Rect x={11} width={6} height={H} fill="#FFFFFF" />
      <Rect y={7} width={W} height={6} fill="#FFFFFF" />
      <Rect x={12} width={4} height={H} fill="#C8102E" />
      <Rect y={8} width={W} height={4} fill="#C8102E" />
    </Frame>
  );
}

function Vn() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#DA251D" />
      <Path d="M14 4.2 L15.3 8.1 L19.4 8.1 L16.1 10.5 L17.4 14.4 L14 12 L10.6 14.4 L11.9 10.5 L8.6 8.1 L12.7 8.1 Z" fill="#FF0" />
    </Frame>
  );
}

function Cn() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#DE2910" />
      <Path d="M5.2 3.1 L5.9 5.2 L8.1 5.2 L6.3 6.5 L7 8.6 L5.2 7.3 L3.4 8.6 L4.1 6.5 L2.3 5.2 L4.5 5.2 Z" fill="#FFDE00" />
      <Circle cx={10.2} cy={2.6} r={0.7} fill="#FFDE00" />
      <Circle cx={11.6} cy={4.2} r={0.7} fill="#FFDE00" />
      <Circle cx={11.6} cy={6.3} r={0.7} fill="#FFDE00" />
      <Circle cx={10.2} cy={7.8} r={0.7} fill="#FFDE00" />
    </Frame>
  );
}

function sunRays(cx: number, cy: number, inner: number, outer: number) {
  const pts: string[] = [];
  for (let i = 0; i < 12; i++) {
    const a = ((-90 + i * 30) * Math.PI) / 180;
    const b = ((-90 + i * 30 + 15) * Math.PI) / 180;
    pts.push(`${cx + Math.cos(a) * outer},${cy + Math.sin(a) * outer}`);
    pts.push(`${cx + Math.cos(b) * inner},${cy + Math.sin(b) * inner}`);
  }
  return pts.join(' ');
}

function Tw() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#FE0000" />
      <Rect width={14} height={10} fill="#000095" />
      <Polygon points={sunRays(7, 5, 1.55, 3.15)} fill="#FFFFFF" />
      <Circle cx={7} cy={5} r={1.45} fill="#FFFFFF" />
      <Circle cx={7} cy={5} r={1.05} fill="#000095" />
      <Circle cx={7} cy={5} r={0.72} fill="#FFFFFF" />
    </Frame>
  );
}

function Jp() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#FFFFFF" />
      <Circle cx={14} cy={10} r={5.2} fill="#BC002D" />
    </Frame>
  );
}

function Trigram({ x, y, rotate, bars }: { x: number; y: number; rotate: number; bars: [boolean, boolean, boolean] }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${rotate})`}>
      {bars.map((solid, i) => {
        const yy = -2.1 + i * 1.7;
        if (solid) return <Rect key={i} x={-2.4} y={yy} width={4.8} height={0.7} fill="#000000" />;
        return (
          <G key={i}>
            <Rect x={-2.4} y={yy} width={2.05} height={0.7} fill="#000000" />
            <Rect x={0.35} y={yy} width={2.05} height={0.7} fill="#000000" />
          </G>
        );
      })}
    </G>
  );
}

function Kr() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#FFFFFF" />
      <Circle cx={14} cy={10} r={4.15} fill="#CD2E3A" />
      <Path d="M14 5.85 A4.15 4.15 0 0 1 14 14.15 A2.075 2.075 0 0 1 14 10 A2.075 2.075 0 0 0 14 5.85 Z" fill="#0047A0" />
      <Trigram x={5.1} y={4.3} rotate={-33} bars={[true, true, true]} />
      <Trigram x={22.9} y={4.3} rotate={33} bars={[false, true, false]} />
      <Trigram x={5.1} y={15.7} rotate={33} bars={[true, false, true]} />
      <Trigram x={22.9} y={15.7} rotate={-33} bars={[false, false, false]} />
    </Frame>
  );
}

function Th() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#A51931" />
      <Rect y={3.3} width={W} height={13.4} fill="#F4F5F8" />
      <Rect y={6.6} width={W} height={6.8} fill="#2D2A4A" />
    </Frame>
  );
}

function Ru() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#FFFFFF" />
      <Rect y={H / 3} width={W} height={H / 3} fill="#0039A6" />
      <Rect y={(H / 3) * 2} width={W} height={H / 3} fill="#D52B1E" />
    </Frame>
  );
}

function Fr() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#FFFFFF" />
      <Rect width={W / 3} height={H} fill="#002395" />
      <Rect x={(W / 3) * 2} width={W / 3} height={H} fill="#ED2939" />
    </Frame>
  );
}

function Es() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#AA151B" />
      <Rect y={5} width={W} height={10} fill="#F1BF00" />
    </Frame>
  );
}

const FLAGS: Record<Language, () => React.ReactElement> = {
  en: Uk,
  vi: Vn,
  'zh-Hans': Cn,
  'zh-Hant': Tw,
  ja: Jp,
  ko: Kr,
  th: Th,
  ru: Ru,
  fr: Fr,
  es: Es,
};

export function LangFlag({ id }: { id: Language }) {
  const Draw = FLAGS[id] ?? Uk;
  return <Draw />;
}
