// Which windows are up, and do touches reach the app after it comes back (23/12).
// Reported on iPhone: now and then, after leaving the app with music on and coming back, nothing answers to touch until the
// app is closed. The log had no line about touches, so it could not say what was in the way. When the app is left again
// (closing it from the app switcher leaves it first) one line now tells it:
//   0 touches received   -> something native sits on top: a window iOS never removed, or iOS holds the touches
//   touches, 0 buttons   -> they arrive but a layer of ours, or the touch system in JavaScript, swallows them
// ("on buttons" counts Tap.tsx only: the dock and lists that scroll read touches their own way)
//   begun ≠ ended        -> a touch was cut off by leaving the app and never closed
import { AppState } from 'react-native';
import { getLogContext, log } from '../data/applog';

const up = new Map<number, string>();
let nextId = 1;
export function windowUp(name: string) {
  const id = nextId++;
  up.set(id, name);
  return () => void up.delete(id);
}
export const windowsUp = () => [...up.values()];

// Runs `then` once the window called `name` has left the screen (at the latest after 1.2 s). iOS stacks a system sheet on
// top of the window that is up; closing that window afterwards closes the SHEET and leaves the see-through window behind,
// and it takes every touch in the app. So a system sheet must wait for the window to be gone
export function afterWindow(name: string, then: () => void) {
  const from = Date.now();
  const look = () => {
    if (windowsUp().includes(name) && Date.now() - from < 1200) return void setTimeout(look, 40);
    setTimeout(then, 120); // its removal has been sent to iOS; give it time to happen
  };
  look();
}

let begun = 0;
let ended = 0;
let pressed = 0;
let first = '';
let since = Date.now();
export const touchPressed = () => void pressed++;
export const rootTouch = {
  onTouchStart: (e: { nativeEvent: { pageX: number; pageY: number } }) => {
    begun++;
    if (!first && e.nativeEvent.pageX >= 0) first = `${Math.round(e.nativeEvent.pageX)},${Math.round(e.nativeEvent.pageY)}`;
  },
  onTouchEnd: () => void ended++,
  onTouchCancel: () => void ended++,
};

let here = AppState.currentState === 'active';
AppState.addEventListener('change', (st) => {
  if (st === 'active') {
    if (here) return;
    here = true;
    since = Date.now();
    const open = begun - ended;
    begun = ended = pressed = 0;
    first = '';
    const w = windowsUp();
    if (w.length || open > 0) log('ui', `back in the app: windows up: ${w.join(', ') || 'none'}${open > 0 ? ` · ${open} touch(es) never ended` : ''} · src/components/touchWatch.ts`);
  } else if (here) {
    here = false;
    log('ui', `touches while open ${((Date.now() - since) / 1000).toFixed(1)}s: ${begun} received (${ended} ended), ${pressed} on buttons${first ? `, first at ${first}` : ''} · windows up: ${windowsUp().join(', ') || 'none'} · ${getLogContext()} · src/components/touchWatch.ts`);
  }
});
