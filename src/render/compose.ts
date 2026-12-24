import { type Fish, health, stage } from "../sim/fish";
import { type Body, COLS, type Pellet, ROWS, SAND, BASE } from "../sim/motion";
import { seeded } from "../sim/random";
import type { Version } from "../sim/settings";
import { DELUXE } from "./deluxe";
import { SPRITES } from "./sprites";

export interface Cell {
  /** 0 is lightest, 9 is darkest. */
  d: number;
  hue: number;
  sat: number;
  /** Water is painted much dimmer than everything else at night. */
  water?: boolean;
}

export type Grid = Cell[][];

/** How many shades a fish loses in each condition. */
const FADE = { healthy: 0, hungry: 1, sick: 3, dead: 0 } as const;

const clamp = (d: number) => Math.max(0, Math.min(9, Math.round(d)));

function put(grid: Grid, x: number, y: number, cell: Cell): void {
  const row = grid[y];
  if (row && x >= 0 && x < row.length) row[x] = cell;
}

const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Smooth random values from 0 to 1, so the water has no repeating stripes. */
function noise(x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const tx = ease(x - x0);
  const ty = ease(y - y0);
  const top = hash(x0, y0) * (1 - tx) + hash(x0 + 1, y0) * tx;
  const bottom = hash(x0, y0 + 1) * (1 - tx) + hash(x0 + 1, y0 + 1) * tx;
  return top * (1 - ty) + bottom * ty;
}

/**
 * Still water that gets darker with depth, with slow shafts of light from the surface.
 * Digits 0-2 by day, up to 3-5 at night.
 */
export function water(dark: number, seconds: number): Grid {
  const shift = Math.round(dark * 3);
  return Array.from({ length: ROWS }, (_, y) => {
    const depth = y / ROWS;
    return Array.from({ length: COLS }, (_, x) => {
      const drift = noise(x * 0.035 + seconds * 0.04, y * 0.06 - seconds * 0.02) - 0.5;
      let d = Math.max(0, Math.min(2, Math.floor(depth * 2.4 + drift * 1.1 + 0.35)));
      // Shafts lean to one side, sway slowly and fade before the bottom.
      const shaft = noise((x - y * 0.45) * 0.08 + Math.sin(seconds * 0.12), seconds * 0.07);
      if (shaft - depth * 0.35 > 0.6) d = Math.max(0, d - 1);
      // Ripples just under the surface.
      if (y < 4 && noise(x * 0.15 - seconds * 0.6, y * 0.5 + seconds * 0.2) > 0.62) d = Math.min(2, d + 1);
      return { d: d + shift, hue: 192, sat: 32, water: true };
    });
  });
}

/** Fills an ellipse, giving each cell the shade for how far from the centre it is. */
function blob(grid: Grid, cx: number, cy: number, rx: number, ry: number, cell: (r: number) => Cell | null): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const r = Math.hypot((x - cx) / rx, (y - cy) / ry);
      if (r > 1) continue;
      const value = cell(r);
      if (value) put(grid, x, y, value);
    }
  }
}

/** A few small streams of round bubbles rising from the sand. */
export function drawBubbles(grid: Grid, seed: number, seconds: number): void {
  const rand = seeded(seed + 1);
  const floor = ROWS - SAND - 1;
  const streams = Math.max(1, Math.round((3 * COLS) / BASE.cols));
  for (let s = 0; s < streams; s++) {
    const x = 4 + Math.floor(rand() * (COLS - 8));
    const offset = rand() * 40;
    for (let i = 0; i < 4; i++) {
      const rise = (seconds * 5 + offset + i * 14) % (floor + 16);
      if (rise > floor) continue;
      const wobble = Math.sin(rise * 0.35 + i) * 2;
      const radius = i % 2 ? 1.2 : 2.2;
      // Hollow in the middle, so a bubble reads as a ring.
      blob(grid, Math.round(x + wobble), Math.round(floor - rise), radius, radius, (r) =>
        r > 0.45 ? { d: 1, hue: 190, sat: 55 } : null,
      );
      // A glint on the upper left.
      put(grid, Math.round(x + wobble) - 1, Math.round(floor - rise) - 1, { d: 0, hue: 190, sat: 40 });
    }
  }
}

export function spriteSize(fish: Fish, now: number): { width: number; height: number } {
  const rows = SPRITES[fish.species][stage(fish, now)][0];
  return { width: rows[0]?.length ?? 0, height: rows.length };
}

export function drawFish(grid: Grid, fish: Fish, body: Body, now: number, version: Version = 1): void {
  const state = health(fish, now);
  const dead = state === "dead";
  // The tail beats faster the faster the fish swims.
  const size = stage(fish, now);
  let rows: readonly (readonly (Cell | null)[])[] = DELUXE[fish.species][size][0];
  if (dead) rows = [...rows].reverse(); // belly up

  const width = rows[0]?.length ?? 0;
  const smooth = !dead;
  // Turning squeezes the fish to a sliver and opens it out the other way.
  const squeeze = smooth ? Math.max(0.2, Math.abs(body.facing)) : 1;
  const forward = smooth ? body.facing >= 0 : body.vx >= 0;
  const middle = (width - 1) / 2;
  // A wave runs from nose to tail, growing towards the tail.
  const bend = (dx: number) =>
    smooth ? Math.round(Math.sin(body.beat * 2.6 + (dx / width) * 5) * (1 - dx / width) ** 2 * Math.max(1, width / 14)) : 0;

  rows.forEach((line, dy) => {
    line.forEach((cell, dx) => {
      if (!cell) return;
      // A weak fish pales, but never below 3, so it stays visible against night water.
      // In the home tank, the lamp above catches the top edge of each fish.
      const lit = version === 2 && !dead && !rows[dy - 1]?.[dx] ? 2 : 0;
      const d = state === "healthy" ? clamp(cell.d - lit) : Math.max(Math.min(cell.d, 3), clamp(cell.d - FADE[state]));
      const sat = dead ? 0 : state === "sick" ? Math.round(cell.sat * 0.45) : cell.sat;
      const col = Math.round(middle + (dx - middle) * squeeze * (forward ? 1 : -1));
      put(grid, Math.round(body.x) + col, Math.round(body.y) + dy + bend(dx), { d, hue: cell.hue, sat });
    });
  });
}

export function drawPellets(grid: Grid, pellets: Pellet[]): void {
  for (const p of pellets) blob(grid, Math.round(p.x), Math.round(p.y), 1.2, 1.2, () => ({ d: 8, hue: 25, sat: 70 }));
}
