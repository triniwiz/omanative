import * as THREE from '@nativescript/canvas-three';
import type { Palette } from '@omanative/core';
import { steer } from './input';
import type { CreateWorld } from './loop';
import { game } from './state';

export const HOW_TO_PLAY = {
  text: 'Weave through the blocks rushing at you and grab the gems.',
  keys: ['←', '→'],
  keysLabel: 'steer (A D, a stick, the d-pad)',
};

const LANES = [-6, -3, 0, 3, 6];
const EDGE = 7.2;
const ROW_GAP = 16;
const SPAWN_Z = -150;
const START_SPEED = 30;
const TOP_SPEED = 75;
const SIDE_SPEED = 16;
const SHIP_Z = 0;
const GEM_POINTS = 25;

interface Thing {
  mesh: THREE.Mesh;
  halfWidth: number;
  gem: boolean;
}

interface Spark {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
}

/**
 * A ship over an endless neon grid: steer between the blocks, collect the gems. It speeds up as
 * you go. Every color comes from the Omarchy theme and changes with it.
 */
export const createWorld: CreateWorld = (canvas, size, palette) => {
  let width = Math.max(1, size.width);
  let height = Math.max(1, size.height);

  const renderer = new THREE.WebGLRenderer({ canvas: canvas as any, antialias: true });
  renderer.setPixelRatio(Math.min(size.scale, 2));
  renderer.setSize(width, height, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(0x000000, 50, 150);

  const camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 400);
  const sky = new THREE.HemisphereLight(0xffffff, 0x222222, 1.4);
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(5, 12, 8);
  scene.add(sky, sun);

  const shipMaterial = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.35, metalness: 0.2 });
  const glowMaterial = new THREE.MeshBasicMaterial();
  const railMaterial = new THREE.MeshBasicMaterial();
  const blockMaterials = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.6 }));
  const gemMaterial = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.2, metalness: 0.4 });
  const sparkMaterial = new THREE.MeshBasicMaterial();

  const hullGeometry = new THREE.ConeGeometry(0.9, 2.6, 3);
  const finGeometry = new THREE.BoxGeometry(3, 0.12, 0.8);
  const exhaustGeometry = new THREE.SphereGeometry(0.28, 12, 8);
  const blockGeometry = new THREE.BoxGeometry(2.4, 2.4, 2.4);
  const gemGeometry = new THREE.OctahedronGeometry(0.6);
  const sparkGeometry = new THREE.BoxGeometry(0.25, 0.25, 0.25);
  const railGeometry = new THREE.BoxGeometry(0.15, 0.15, 400);

  const ship = new THREE.Group();
  const hull = new THREE.Mesh(hullGeometry, shipMaterial);
  hull.rotation.x = -Math.PI / 2;
  const fins = new THREE.Mesh(finGeometry, shipMaterial);
  fins.position.set(0, -0.1, 0.6);
  const exhaust = new THREE.Mesh(exhaustGeometry, glowMaterial);
  exhaust.position.set(0, 0, 1.35);
  ship.add(hull, fins, exhaust);
  scene.add(ship);

  for (const x of [-EDGE - 0.8, EDGE + 0.8]) {
    const rail = new THREE.Mesh(railGeometry, railMaterial);
    rail.position.set(x, 0.1, -150);
    scene.add(rail);
  }

  let grid: THREE.GridHelper | null = null;
  const things: Thing[] = [];
  const sparks: Spark[] = [];

  let speed = START_SPEED;
  let shipX = 0;
  let sideVelocity = 0;
  let travelled = 0;
  let nextRow = ROW_GAP;
  let bonus = 0;
  let shake = 0;
  let time = 0;

  function setPalette(p: Palette) {
    (scene.background as THREE.Color).set(p.background);
    scene.fog!.color.set(p.background);
    shipMaterial.color.set(p.foreground);
    shipMaterial.emissive.set(p.accent).multiplyScalar(0.25);
    glowMaterial.color.set(p.accent);
    railMaterial.color.set(p.accent);
    [p.red, p.orange, p.magenta].forEach((c, i) => {
      blockMaterials[i].color.set(c);
      blockMaterials[i].emissive.set(c).multiplyScalar(0.2);
    });
    gemMaterial.color.set(p.yellow);
    gemMaterial.emissive.set(p.yellow).multiplyScalar(0.45);
    sparkMaterial.color.set(p.orange);

    if (grid) {
      scene.remove(grid);
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
    }
    grid = new THREE.GridHelper(400, 100, new THREE.Color(p.accent), new THREE.Color(p.muted || p.selection));
    grid.position.z = -150;
    scene.add(grid);
  }

  function clearThings() {
    for (const t of things) scene.remove(t.mesh);
    things.length = 0;
    for (const s of sparks) scene.remove(s.mesh);
    sparks.length = 0;
  }

  function reset() {
    clearThings();
    speed = START_SPEED;
    shipX = 0;
    sideVelocity = 0;
    travelled = 0;
    nextRow = ROW_GAP;
    bonus = 0;
    ship.visible = true;
  }

  /** A row of blocks across the lanes, always with a way through, and maybe a gem in it. */
  function spawnRow() {
    const open = Math.floor(Math.random() * LANES.length);
    const blocked = LANES.filter((_, i) => i !== open && Math.random() < 0.45);
    for (const x of blocked) {
      const mesh = new THREE.Mesh(blockGeometry, blockMaterials[Math.floor(Math.random() * blockMaterials.length)]);
      mesh.position.set(x, 1.2, SPAWN_Z);
      scene.add(mesh);
      things.push({ mesh, halfWidth: 1.2, gem: false });
    }
    if (Math.random() < 0.6) {
      const mesh = new THREE.Mesh(gemGeometry, gemMaterial);
      mesh.position.set(LANES[open], 1.2, SPAWN_Z);
      scene.add(mesh);
      things.push({ mesh, halfWidth: 0.6, gem: true });
    }
  }

  function burst(at: THREE.Vector3, count: number) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(sparkGeometry, sparkMaterial);
      mesh.position.copy(at);
      scene.add(mesh);
      const velocity = new THREE.Vector3((Math.random() - 0.5) * 14, Math.random() * 10 + 2, (Math.random() - 0.5) * 14);
      sparks.push({ mesh, velocity, life: 0.8 + Math.random() * 0.6 });
    }
  }

  function crash() {
    ship.visible = false;
    burst(ship.position, 40);
    shake = 0.5;
    game.set({ phase: 'over' });
  }

  function play(dt: number) {
    const input = steer();
    sideVelocity += (input.x * SIDE_SPEED - sideVelocity) * Math.min(1, dt * 10);
    shipX = Math.max(-EDGE, Math.min(EDGE, shipX + sideVelocity * dt));

    speed = Math.min(TOP_SPEED, speed + dt * 0.9);
    const step = speed * dt;
    travelled += step;
    if (travelled >= nextRow) {
      spawnRow();
      nextRow += ROW_GAP;
    }

    for (let i = things.length - 1; i >= 0; i--) {
      const t = things[i];
      t.mesh.position.z += step;
      const z = t.mesh.position.z;
      if (z > 14) {
        scene.remove(t.mesh);
        things.splice(i, 1);
        continue;
      }
      const hit = Math.abs(z - SHIP_Z) < 1.3 + (t.gem ? 0.2 : 0) && Math.abs(t.mesh.position.x - shipX) < t.halfWidth + 0.8;
      if (!hit) continue;
      if (t.gem) {
        bonus += GEM_POINTS;
        burst(t.mesh.position, 12);
        scene.remove(t.mesh);
        things.splice(i, 1);
      } else {
        crash();
        return;
      }
    }

    const score = Math.floor(travelled / 4) + bonus;
    if (score !== game.get().score) game.set({ score });
  }

  function frame(dt: number) {
    const { phase } = game.get();
    if (phase === 'paused') {
      renderer.render(scene, camera);
      return;
    }
    time += dt;
    if (phase === 'playing') play(dt);
    else if (phase === 'ready') sideVelocity *= 0.9;

    // the grid always flows, slower between runs
    const flow = phase === 'playing' ? speed : 10;
    if (grid) grid.position.z = -150 + ((time * flow) % 4);

    for (const t of things) if (t.gem) t.mesh.rotation.y += dt * 3;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      s.velocity.y -= 25 * dt;
      s.mesh.position.addScaledVector(s.velocity, dt);
      s.mesh.rotation.x += dt * 8;
      if (s.life <= 0) {
        scene.remove(s.mesh);
        sparks.splice(i, 1);
      }
    }

    ship.position.set(shipX, 1 + Math.sin(time * 3) * 0.12, SHIP_Z);
    ship.rotation.z = -sideVelocity * 0.035;
    exhaust.scale.setScalar(0.8 + Math.sin(time * 30) * 0.2);

    shake = Math.max(0, shake - dt);
    const jitter = shake * 0.6;
    camera.position.set(shipX * 0.6 + (Math.random() - 0.5) * jitter, 4.5 + (Math.random() - 0.5) * jitter, 10);
    camera.lookAt(shipX * 0.4, 1, -14);
    renderer.render(scene, camera);
  }

  function resize(w: number, h: number, scale: number) {
    width = w;
    height = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(scale, 2));
    renderer.setSize(w, h, false);
  }

  function dispose() {
    clearThings();
    if (grid) {
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
    }
    for (const g of [hullGeometry, finGeometry, exhaustGeometry, blockGeometry, gemGeometry, sparkGeometry, railGeometry]) g.dispose();
    for (const m of [shipMaterial, glowMaterial, railMaterial, gemMaterial, sparkMaterial, ...blockMaterials]) m.dispose();
    renderer.dispose();
  }

  setPalette(palette);
  resize(width, height, size.scale);
  return { frame, resize, setPalette, reset, dispose };
};
