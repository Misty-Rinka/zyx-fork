// Test switches for the glass (16/12, Android: 60 Hz phones went from ~56 fps on 1.3.0 to ~43 fps on 1.4.0 in the
// field logs, on every screen).
//  perCard:  no page-wide refraction canvas; every glass draws its own small canvas, as in 1.3.0 (the page-wide one
//            came on 07/12, between the two releases)
//  iosDock:  iOS, the dock and mini player are real iOS glass (see-through and refracting what is really behind)
//            whatever the glass type; since 09/12 the ColorOS 17 type gave them a live blur with no refraction
//  dockEdge: the see-through dock (ColorOS 17 look) also gets the bent edge band: live blur in the middle, the
//            cushion edge refracting the app background round it (the band cannot see the content under it)
//  dockBlur: Android 12+, the dock and mini player blur what is really behind them (glass/blurTarget.ts) Two ways to make the same picture cheaper, each on its own switch in Theme Studio so they can be
// compared on a phone; both off = the layer draws exactly as before.
// (A third was tried and cannot be done: keeping one lens shader per glass instead of making a new one on every frame
// of a scroll. The shader has to know where its glass is on screen, a uniform is the only way to tell it, and Skia
// gives a runtime shader no sk_FragCoord to read that from the pixel instead: "unknown identifier", checked 16/12.)
//  half:  the layer's canvas at half size, stretched back (what it draws is an already blurred background)
//  band:  the lens shader only on the bent edge band; the flat middle is the background drawn as a plain image
import { useSyncExternalStore } from 'react';
import { kvGet, kvSet } from '../../data/db';

export type GlassEngine = { half: boolean; band: boolean; perCard: boolean; dockBlur: boolean; iosDock: boolean; dockEdge: boolean };
const KEY = 'zyx.glassEngine';
const OFF: GlassEngine = { half: false, band: false, perCard: false, dockBlur: false, iosDock: false, dockEdge: false };
let cur: GlassEngine | null = null;
const subs = new Set<() => void>();

export function getGlassEngine(): GlassEngine {
  if (!cur) {
    try {
      const saved = kvGet<Partial<GlassEngine>>(KEY) ?? {};
      cur = { half: !!saved.half, band: !!saved.band, perCard: !!saved.perCard, dockBlur: !!saved.dockBlur, iosDock: !!saved.iosDock, dockEdge: !!saved.dockEdge };
    } catch {
      cur = OFF;
    }
  }
  return cur;
}
export function setGlassEngine(part: Partial<GlassEngine>) {
  cur = { ...getGlassEngine(), ...part };
  try {
    kvSet(KEY, cur);
  } catch {}
  subs.forEach((f) => f());
}
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const useGlassEngine = () => useSyncExternalStore(sub, getGlassEngine);
export const engineName = (e: GlassEngine) => [e.perCard && 'perCard', e.half && 'half', e.band && 'band', e.dockBlur && 'dockBlur', e.iosDock && 'iosDock', e.dockEdge && 'dockEdge'].filter(Boolean).join('+') || 'off';
