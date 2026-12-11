// PixiJS's hooks into the native canvas (DOM adapter, sizes, pointer events). Before any Application.
import '@nativescript/canvas-pixi';
import { Application, Container, GlLimitsSystem, Graphics } from 'pixi.js';
import type { Palette } from '@omanative/core';
import { steer } from './input';
import type { CreateWorld } from './loop';
import { game } from './state';

// Batches sample at most 16 textures. In a VM on a Mac (virgl over Metal) the driver reports 32
// but samples only 16, and PixiJS would draw nothing.
const contextChange = GlLimitsSystem.prototype.contextChange;
GlLimitsSystem.prototype.contextChange = function (this: GlLimitsSystem, ...args: unknown[]) {
  (contextChange as (...a: unknown[]) => void).apply(this, args);
  this.maxBatchableTextures = Math.min(this.maxBatchableTextures, 16);
};

export const HOW_TO_PLAY = {
  text: 'Collect the sparks. Every few, another drifter joins in: stay clear of them.',
  keys: ['←', '→', '↑', '↓'],
  keysLabel: 'move (WASD, a stick, the d-pad)',
};

const PLAYER_RADIUS = 12;
const SPARK_RADIUS = 9;
const DRIFTER_RADIUS = 15;
const ACCELERATION = 2200;
const TOP_SPEED = 420;
const FRICTION = 5;
const SPARK_POINTS = 10;
const SPARKS_PER_DRIFTER = 3;
const TRAIL = 18;

interface Drifter {
  shape: Graphics;
  vx: number;
  vy: number;
  spin: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const color = (hex: string) => parseInt(hex.replace('#', ''), 16);

/**
 * A top-down arena: steer a glowing dot, collect sparks, and dodge the drifters bouncing off the
 * walls, one more every few sparks. Every color comes from the Omarchy theme and changes with it.
 */
export const createWorld: CreateWorld = async (canvas, size, initial) => {
  let width = Math.max(1, size.width);
  let height = Math.max(1, size.height);
  let palette = initial;

  const app = new Application();
  await app.init({
    canvas: canvas as any,
    preference: 'webgl',
    width,
    height,
    resolution: size.scale,
    autoDensity: false,
    antialias: true,
    background: palette.background,
    // runWorld owns the frame loop and calls render()
    autoStart: false,
    sharedTicker: false,
  });

  const backdrop = new Graphics();
  const effects = new Graphics();
  const drifterLayer = new Container();
  const halo = new Graphics().circle(0, 0, PLAYER_RADIUS * 2.2).fill({ color: 0xffffff, alpha: 0.18 });
  const core = new Graphics().circle(0, 0, PLAYER_RADIUS).fill(0xffffff);
  const player = new Container();
  player.addChild(halo, core);
  const spark = new Graphics().star(0, 0, 4, SPARK_RADIUS * 1.4, SPARK_RADIUS * 0.55).fill(0xffffff);
  const world = new Container();
  world.addChild(backdrop, effects, spark, drifterLayer, player);
  app.stage.addChild(world);

  const drifters: Drifter[] = [];
  const particles: Particle[] = [];
  const trail: { x: number; y: number }[] = [];
  let x = width / 2;
  let y = height / 2;
  let vx = 0;
  let vy = 0;
  let collected = 0;
  let shake = 0;
  let time = 0;

  function drawBackdrop() {
    backdrop.clear();
    for (let gx = 20; gx < width; gx += 40) {
      for (let gy = 20; gy < height; gy += 40) backdrop.circle(gx, gy, 1.2);
    }
    backdrop.fill({ color: palette.muted || palette.selection, alpha: 0.6 });
    backdrop.rect(1, 1, width - 2, height - 2).stroke({ color: palette.accent, width: 2, alpha: 0.5 });
  }

  function setPalette(p: Palette) {
    palette = p;
    app.renderer.background.color = p.background;
    halo.tint = color(p.accent);
    core.tint = color(p.foreground);
    spark.tint = color(p.yellow);
    for (const d of drifters) d.shape.tint = color(p.red);
    drawBackdrop();
  }

  function placeSpark() {
    for (let tries = 0; tries < 30; tries++) {
      spark.position.set(40 + Math.random() * (width - 80), 40 + Math.random() * (height - 80));
      const farFromPlayer = Math.hypot(spark.x - x, spark.y - y) > 120;
      const farFromDrifters = drifters.every((d) => Math.hypot(spark.x - d.shape.x, spark.y - d.shape.y) > 60);
      if (farFromPlayer && farFromDrifters) return;
    }
  }

  /** A drifter from a random edge, heading inwards. */
  function addDrifter() {
    const shape = new Graphics().star(0, 0, 7, DRIFTER_RADIUS, DRIFTER_RADIUS * 0.6).fill(0xffffff);
    shape.tint = color(palette.red);
    const edge = Math.floor(Math.random() * 4);
    shape.position.set(edge === 1 ? width - 20 : edge === 3 ? 20 : Math.random() * width, edge === 0 ? 20 : edge === 2 ? height - 20 : Math.random() * height);
    const angle = Math.atan2(height / 2 - shape.y, width / 2 - shape.x) + (Math.random() - 0.5);
    const speed = 110 + Math.random() * 60 + drifters.length * 6;
    drifterLayer.addChild(shape);
    drifters.push({ shape, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, spin: (Math.random() - 0.5) * 4 });
  }

  function burst(atX: number, atY: number, count: number, hex: string) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 260;
      particles.push({ x: atX, y: atY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.4 + Math.random() * 0.5, color: hex });
    }
  }

  function reset() {
    for (const d of drifters) d.shape.destroy();
    drifters.length = 0;
    particles.length = 0;
    trail.length = 0;
    x = width / 2;
    y = height / 2;
    vx = vy = 0;
    collected = 0;
    player.visible = true;
    addDrifter();
    addDrifter();
    placeSpark();
  }

  function play(dt: number) {
    const input = steer();
    vx += input.x * ACCELERATION * dt;
    vy += input.y * ACCELERATION * dt;
    const damping = Math.exp(-FRICTION * dt);
    vx *= damping;
    vy *= damping;
    const speed = Math.hypot(vx, vy);
    if (speed > TOP_SPEED) {
      vx *= TOP_SPEED / speed;
      vy *= TOP_SPEED / speed;
    }
    x = Math.max(PLAYER_RADIUS, Math.min(width - PLAYER_RADIUS, x + vx * dt));
    y = Math.max(PLAYER_RADIUS, Math.min(height - PLAYER_RADIUS, y + vy * dt));

    if (Math.hypot(spark.x - x, spark.y - y) < PLAYER_RADIUS + SPARK_RADIUS) {
      collected++;
      burst(spark.x, spark.y, 18, palette.yellow);
      game.set({ score: collected * SPARK_POINTS });
      if (collected % SPARKS_PER_DRIFTER === 0 && drifters.length < 30) addDrifter();
      placeSpark();
    }

    for (const d of drifters) {
      if (Math.hypot(d.shape.x - x, d.shape.y - y) < PLAYER_RADIUS + DRIFTER_RADIUS * 0.75) {
        player.visible = false;
        burst(x, y, 50, palette.red);
        shake = 0.45;
        game.set({ phase: 'over' });
        return;
      }
    }
  }

  function moveDrifters(dt: number) {
    for (const d of drifters) {
      const s = d.shape;
      s.x += d.vx * dt;
      s.y += d.vy * dt;
      s.rotation += d.spin * dt;
      if (s.x < DRIFTER_RADIUS || s.x > width - DRIFTER_RADIUS) {
        d.vx = -d.vx;
        s.x = Math.max(DRIFTER_RADIUS, Math.min(width - DRIFTER_RADIUS, s.x));
      }
      if (s.y < DRIFTER_RADIUS || s.y > height - DRIFTER_RADIUS) {
        d.vy = -d.vy;
        s.y = Math.max(DRIFTER_RADIUS, Math.min(height - DRIFTER_RADIUS, s.y));
      }
    }
  }

  function drawEffects(dt: number) {
    effects.clear();
    if (player.visible) {
      trail.push({ x, y });
      if (trail.length > TRAIL) trail.shift();
      trail.forEach((p, i) => effects.circle(p.x, p.y, (PLAYER_RADIUS * (i + 1)) / TRAIL).fill({ color: palette.accent, alpha: (0.35 * (i + 1)) / TRAIL }));
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      effects.circle(p.x, p.y, 2.5).fill({ color: p.color, alpha: Math.min(1, p.life * 2) });
    }
  }

  function frame(dt: number) {
    const { phase } = game.get();
    if (phase !== 'paused') {
      time += dt;
      if (phase === 'playing') play(dt);
      moveDrifters(dt);
      drawEffects(dt);
      spark.scale.set(1 + Math.sin(time * 6) * 0.15);
      spark.rotation += dt;
      spark.visible = phase !== 'ready';
      player.position.set(x, y);
      halo.scale.set(1 + Math.sin(time * 4) * 0.08);
      shake = Math.max(0, shake - dt);
      world.position.set((Math.random() - 0.5) * shake * 24, (Math.random() - 0.5) * shake * 24);
    }
    app.render();
  }

  function resize(w: number, h: number, scale: number) {
    width = w;
    height = h;
    app.renderer.resize(w, h, scale);
    x = Math.min(x, w - PLAYER_RADIUS);
    y = Math.min(y, h - PLAYER_RADIUS);
    drawBackdrop();
  }

  function dispose() {
    app.destroy({ removeView: false }, { children: true });
  }

  setPalette(palette);
  // something to watch before the first run
  addDrifter();
  addDrifter();
  addDrifter();
  return { frame, resize, setPalette, reset, dispose };
};
