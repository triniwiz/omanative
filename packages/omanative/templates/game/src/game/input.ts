import { isKeyDown, onKey, shortcut } from '@omanative/core';
import { getGamepads } from '@nativescript/canvas-gamepad';
import { game } from './state';

/** Start (Enter, Space, A, Start) and pause (Escape, P, Start while playing). */
export type Button = 'start' | 'pause';

interface Pad {
  axes: readonly number[];
  buttons: readonly { pressed: boolean }[];
}

// standard gamepad mapping
const PAD_A = 0;
const PAD_START = 9;
const PAD_UP = 12;
const PAD_DOWN = 13;
const PAD_LEFT = 14;
const PAD_RIGHT = 15;
const DEAD_ZONE = 0.2;

const KEY_BUTTONS: Record<string, Button> = { return: 'start', space: 'start', escape: 'pause', p: 'pause' };
const MOVE_KEYS = ['left', 'right', 'up', 'down', 'a', 'd', 'w', 's'];

const listeners = new Set<(button: Button) => void>();
const emit = (button: Button) => listeners.forEach((l) => l(button));

onKey((key, down) => {
  if (down && KEY_BUTTONS[key]) emit(KEY_BUTTONS[key]);
});
// The game's keys don't also press a focused button or move focus around the HUD.
for (const key of Object.keys(KEY_BUTTONS)) shortcut(key, () => true);
for (const key of MOVE_KEYS) shortcut(key, () => game.get().phase === 'playing');

/** Calls `listener` on each press of a game button. Returns the unsubscribe. */
export function onButton(listener: (button: Button) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function pads(): Pad[] {
  try {
    return ((getGamepads() as unknown as (Pad | null)[]) ?? []).filter((p): p is Pad => !!p);
  } catch {
    return [];
  }
}

const keys = (...names: string[]) => (names.some(isKeyDown) ? 1 : 0);
const deadZone = (v = 0) => (Math.abs(v) < DEAD_ZONE ? 0 : v);

/** Where the player is steering, -1..1 on each axis (y points down): arrows or WASD, a stick or a d-pad. */
export function steer(): { x: number; y: number } {
  let x = keys('right', 'd') - keys('left', 'a');
  let y = keys('down', 's') - keys('up', 'w');
  for (const pad of pads()) {
    const held = (i: number) => (pad.buttons[i]?.pressed ? 1 : 0);
    x += deadZone(pad.axes[0]) + held(PAD_RIGHT) - held(PAD_LEFT);
    y += deadZone(pad.axes[1]) + held(PAD_DOWN) - held(PAD_UP);
  }
  const length = Math.hypot(x, y);
  return length > 1 ? { x: x / length, y: y / length } : { x, y };
}

let padsHeld: boolean[][] = [];

/** Turns gamepad presses into buttons. The frame loop calls it once a frame. */
export function pollPads() {
  const now = pads().map((pad) => [!!pad.buttons[PAD_A]?.pressed, !!pad.buttons[PAD_START]?.pressed]);
  now.forEach(([a, start], i) => {
    const [wasA, wasStart] = padsHeld[i] ?? [false, false];
    if (a && !wasA) emit('start');
    if (start && !wasStart) emit(game.get().phase === 'playing' || game.get().phase === 'paused' ? 'pause' : 'start');
  });
  padsHeld = now;
}
