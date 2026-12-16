// Test switches for the refraction layer (16/12, Android glass too slow: half the frames dropped on Liquid in the
// field logs). Two ways to make the same picture cheaper, each on its own switch in Theme Studio so they can be
// compared on a phone; both off = the layer draws exactly as before.
// (A third was tried and cannot be done: keeping one lens shader per glass instead of making a new one on every frame
// of a scroll. The shader has to know where its glass is on screen, a uniform is the only way to tell it, and Skia
// gives a runtime shader no sk_FragCoord to read that from the pixel instead: "unknown identifier", checked 16/12.)
//  half:  the layer's canvas at half size, stretched back (what it draws is an already blurred background)
//  band:  the lens shader only on the bent edge band; the flat middle is the background drawn as a plain image
import { useSyncExternalStore } from 'react';
import { kvGet, kvSet } from '../../data/db';

export type GlassEngine = { half: boolean; band: boolean };
const KEY = 'zyx.glassEngine';
const OFF: GlassEngine = { half: false, band: false };
let cur: GlassEngine | null = null;
const subs = new Set<() => void>();

export function getGlassEngine(): GlassEngine {
  if (!cur) {
    try {
      const saved = kvGet<Partial<GlassEngine>>(KEY) ?? {};
      cur = { half: !!saved.half, band: !!saved.band };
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
export const engineName = (e: GlassEngine) => [e.half && 'half', e.band && 'band'].filter(Boolean).join('+') || 'off';
