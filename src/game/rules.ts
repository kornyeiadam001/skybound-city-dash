// Pure game rules: no React, no three.js. The scene only draws this state.
export const CORRIDOR = 13; // how far left/right the player can fly
export const MIN_Y = 3;
export const MAX_Y = 42;
export const SPAN = 320; // length of the looping city
export const START_SPEED = 28;
export const MAX_SPEED = 70;
export const SPEED_GAIN = 1 / 60; // speed gained per unit flown
export const FOLLOW = 9; // how quickly the player reaches the finger target
export const KEY_SPEED = 24;
export const COIN_STEP = 4;
export const COINS_PER_GROUP = 5;
const COIN_SPAN = 280;
const HIT = 0.45;
const BRAND_ROWS = [
  [4, -1],
  [10, 1],
  [16, -1],
] as const;

export interface Building {
  obstacle: boolean;
  slot: number; // side buildings: column 0-2, obstacles: 0 left / 1 right
  side: number;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  tint: number;
  brand?: boolean; // company headquarters: taller glass tower that carries the company sign
  low?: boolean; // short building in front of a headquarters, so its sign is not hidden
}
export interface CoinGroup {
  x: number;
  y: number;
  z: number;
  taken: boolean[];
}
export interface Game {
  buildings: Building[];
  coins: CoinGroup[];
  px: number;
  py: number;
  tx: number;
  ty: number;
  bank: number;
  speed: number;
  dist: number;
  coinCount: number;
  alive: boolean;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function roll(b: Building) {
  b.tint = Math.floor(Math.random() * 6);
  if (b.obstacle) {
    // Left slot and right slot never close the middle gap, so there is always a way through.
    if (b.slot === 2) {
      // Middle tower on its own row: the sides stay open.
      b.x = rnd(-4, 4);
      b.w = rnd(6, 9);
    } else {
      b.x = (b.slot === 0 ? -1 : 1) * rnd(5, 11);
      b.w = rnd(5, 7);
    }
    b.d = rnd(8, 12);
    b.h = Math.random() < (b.slot === 2 ? 0.6 : 0.35) ? 75 : rnd(8, 30);
  } else {
    b.w = rnd(12, 18);
    b.d = rnd(10, 14);
    b.x = b.side * (25 + b.slot * 20);
    b.h = rnd(18, 48) + b.slot * 18;
    if (b.brand) {
      b.w = rnd(15, 18);
      b.x = b.side * 25;
      b.h = rnd(52, 60);
      b.tint = 4;
    }
    if (b.low) b.h = rnd(9, 15);
  }
}

function rollCoins(c: CoinGroup, g: Game) {
  c.x = rnd(-10, 10);
  c.y = rnd(6, 34);
  c.taken = c.taken.map(() => false);
  const back = c.z - COIN_STEP * COINS_PER_GROUP;
  for (const b of g.buildings) {
    if (!b.obstacle) continue;
    if (b.z + b.d / 2 + 2 < back || b.z - b.d / 2 - 2 > c.z) continue;
    if (Math.abs(c.x - b.x) > b.w / 2 + 1.5) continue;
    if (b.h > MAX_Y) c.x = b.x > 0 ? b.x - b.w / 2 - 3 : b.x + b.w / 2 + 3;
    else c.y = Math.max(c.y, b.h + 3);
  }
}

export function createGame(): Game {
  const g: Game = {
    buildings: [],
    coins: [],
    px: 0,
    py: 22,
    tx: 0,
    ty: 22,
    bank: 0,
    speed: START_SPEED,
    dist: 0,
    coinCount: 0,
    alive: true,
  };
  for (let r = 0; r < 20; r++)
    for (const side of [-1, 1])
      for (let slot = 0; slot < 3; slot++) {
        const b: Building = { obstacle: false, slot, side, x: 0, z: 20 - r * 16, w: 1, d: 1, h: 1, tint: 0 };
        // Three headquarters towers next to the street, spread along the city.
        if (slot === 0 && BRAND_ROWS.some(([row, s]) => row === r && s === side)) b.brand = true;
        if (slot === 0 && BRAND_ROWS.some(([row, s]) => (row === r + 1 || row === r + 2) && s === side)) b.low = true;
        roll(b);
        g.buildings.push(b);
      }
  for (let r = 0; r < 8; r++)
    for (let slot = 0; slot < 2; slot++) {
      const b: Building = { obstacle: true, slot, side: 0, x: 0, z: -90 - r * 40, w: 1, d: 1, h: 1, tint: 0 };
      roll(b);
      g.buildings.push(b);
    }
  for (let r = 0; r < 8; r++) {
    const b: Building = { obstacle: true, slot: 2, side: 0, x: 0, z: -110 - r * 40, w: 1, d: 1, h: 1, tint: 0 };
    roll(b);
    g.buildings.push(b);
  }
  for (let i = 0; i < 6; i++) {
    const c: CoinGroup = { x: 0, y: 0, z: -50 - i * (COIN_SPAN / 6), taken: Array<boolean>(COINS_PER_GROUP).fill(false) };
    rollCoins(c, g);
    g.coins.push(c);
  }
  return g;
}

export function moveTarget(g: Game, dx: number, dy: number) {
  g.tx = clamp(g.tx + dx, -CORRIDOR, CORRIDOR);
  g.ty = clamp(g.ty + dy, MIN_Y, MAX_Y);
}

export function step(g: Game, dt: number, keyX: number, keyY: number) {
  if (!g.alive) return;
  moveTarget(g, keyX * KEY_SPEED * dt, keyY * KEY_SPEED * dt);
  const k = Math.min(1, dt * FOLLOW);
  const dx = (g.tx - g.px) * k;
  g.px += dx;
  g.py += (g.ty - g.py) * k;
  g.bank += (clamp((g.tx - g.px) * 0.25, -0.7, 0.7) - g.bank) * Math.min(1, dt * 6);
  g.speed = Math.min(MAX_SPEED, START_SPEED + g.dist * SPEED_GAIN);
  const move = g.speed * dt;
  g.dist += move;

  for (const b of g.buildings) {
    b.z += move;
    if (b.z > 20) {
      b.z -= SPAN;
      roll(b);
    }
    if (
      b.obstacle &&
      Math.abs(b.z) < b.d / 2 + HIT &&
      Math.abs(g.px - b.x) < b.w / 2 + HIT &&
      g.py < b.h + HIT
    )
      g.alive = false;
  }
  for (const c of g.coins) {
    c.z += move;
    if (c.z - COIN_STEP * COINS_PER_GROUP > 10) {
      c.z -= COIN_SPAN;
      rollCoins(c, g);
    }
    for (let j = 0; j < COINS_PER_GROUP; j++) {
      if (c.taken[j]) continue;
      const z = c.z - j * COIN_STEP;
      if (Math.abs(z) < 1.6 && Math.abs(c.x - g.px) < 1.8 && Math.abs(c.y - g.py) < 1.8) {
        c.taken[j] = true;
        g.coinCount++;
      }
    }
  }
}

export const score = (g: Game) => Math.floor(g.dist) * 10 + g.coinCount * 100;
