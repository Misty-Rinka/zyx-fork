// Language flags drawn by the app (SVG), so an OEM that hides flag emoji for regional rules still shows them.
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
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

function Us() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#B22234" />
      {[1, 3, 5, 7, 9].map((i) => (
        <Rect key={i} y={(H / 13) * i} width={W} height={H / 13} fill="#FFFFFF" />
      ))}
      <Rect width={12} height={(H / 13) * 7} fill="#3C3B6E" />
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

function Tw() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#FE0000" />
      <Rect width={14} height={10} fill="#000095" />
      <Circle cx={7} cy={5} r={2.4} fill="#FFFFFF" />
      <Circle cx={7} cy={5} r={1.5} fill="#000095" />
      <Circle cx={7} cy={5} r={1.05} fill="#FFFFFF" />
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

function Kr() {
  return (
    <Frame>
      <Rect width={W} height={H} fill="#FFFFFF" />
      <Path d="M14 10 m-4.4 0 a4.4 4.4 0 1 0 8.8 0 a4.4 4.4 0 1 0 -8.8 0" fill="#CD2E3A" />
      <Path d="M9.6 10 a4.4 4.4 0 0 0 8.8 0 a2.2 2.2 0 0 1 -4.4 0 a2.2 2.2 0 0 0 -4.4 0" fill="#0047A0" />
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

const FLAGS: Record<Language, () => React.ReactElement> = {
  en: Us,
  vi: Vn,
  'zh-Hans': Cn,
  'zh-Hant': Tw,
  ja: Jp,
  ko: Kr,
  th: Th,
};

export function LangFlag({ id }: { id: Language }) {
  const Draw = FLAGS[id] ?? Us;
  return <Draw />;
}
