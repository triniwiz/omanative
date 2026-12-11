import type { Canvas } from '@nativescript/canvas';
import type { Palette } from '@omanative/core';
import { pollPads } from './input';

export interface Size {
  /** Layout size in dp. */
  width: number;
  height: number;
  /** Device pixels per dp. */
  scale: number;
}

/** What src/game/world.ts makes: the game itself, drawn on the canvas. */
export interface World {
  /** Every frame while the window shows the game. `dt` is in seconds. */
  frame(dt: number): void;
  /** The canvas changed size (dp) or scale; its backing store already matches. */
  resize(width: number, height: number, scale: number): void;
  /** The Omarchy theme changed. */
  setPalette(palette: Palette): void;
  /** A new run starts: clear the board. */
  reset(): void;
  dispose(): void;
}

export type CreateWorld = (canvas: Canvas, size: Size, palette: Palette) => World | Promise<World>;

/**
 * Runs the world on `canvas` and returns its teardown. Keeps the backing store at layout size
 * times the screen scale (a canvas starts at 300x150, as on the web), drives one
 * requestAnimationFrame loop, paused while the canvas is unloaded, and polls the gamepads.
 */
export function runWorld(
  canvas: Canvas,
  create: CreateWorld,
  palette: Palette,
  onStart: (world: World) => void,
  onError: (error: unknown) => void,
): () => void {
  let scale = 1;
  let world: World | null = null;
  let disposed = false;
  let frameId = 0;
  let last = 0;
  let width = 0;
  let height = 0;

  // Checked every frame: a canvas in a MasonKit layout may never raise layoutChanged.
  function syncSize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const s = (globalThis as any).devicePixelRatio || 1;
    if (!w || !h || (w === width && h === height && s === scale)) return false;
    width = w;
    height = h;
    scale = s;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    return true;
  }

  function tick(time: number) {
    frameId = 0;
    if (disposed || !world) return;
    // a long stall (a breakpoint, a hidden window) shouldn't teleport anything
    const dt = last ? Math.min((time - last) / 1000, 0.1) : 1 / 60;
    last = time;
    try {
      if (syncSize()) world.resize(width, height, scale);
      pollPads();
      world.frame(dt);
    } catch (error) {
      fail(error);
      return;
    }
    schedule();
  }

  function schedule() {
    if (!frameId && !disposed && world && canvas.isLoaded) frameId = requestAnimationFrame(tick);
  }

  function pause() {
    if (frameId) cancelAnimationFrame(frameId);
    frameId = 0;
    last = 0;
  }

  function fail(error: unknown) {
    pause();
    console.error('[game]', error);
    onError(error);
  }

  // The world starts at the canvas' real size: a renderer made at 0x0 or 1x1 may never recover.
  function begin() {
    if (disposed) return;
    if (!syncSize()) {
      frameId = requestAnimationFrame(begin);
      return;
    }
    frameId = 0;
    Promise.resolve()
      .then(() => create(canvas, { width, height, scale }, palette))
      .then((created) => {
        if (disposed) {
          created.dispose();
          return;
        }
        world = created;
        onStart(created);
        schedule();
      })
      .catch(fail);
  }

  canvas.on('loaded', schedule);
  canvas.on('unloaded', pause);
  begin();

  return () => {
    disposed = true;
    pause();
    canvas.off('loaded', schedule);
    canvas.off('unloaded', pause);
    world?.dispose();
    world = null;
  };
}
