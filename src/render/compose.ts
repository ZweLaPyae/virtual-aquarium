import { type Fish, SPECIES, health, stage } from "../sim/fish";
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
  /** Something in the distance, painted faintly (version 2). */
  far?: boolean;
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

/** Sand, plants and rocks, fixed for a given seed. */
export function decorate(grid: Grid, seed: number, seconds: number): void {
  const rand = seeded(seed);
  for (let y = ROWS - SAND; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) put(grid, x, y, { d: 3 + Math.floor(rand() * 3), hue: 42, sat: 55 });
  }

  const floor = ROWS - SAND - 1;
  const plants = Math.round(((4 + Math.floor(rand() * 4)) * COLS) / BASE.cols);
  for (let i = 0; i < plants; i++) {
    const x = 4 + Math.floor(rand() * (COLS - 8));
    const height = 8 + Math.floor(rand() * 18);
    const hue = 100 + Math.floor(rand() * 60);
    const stem = (h: number) => x + Math.round(Math.sin(seconds * 0.8 + h * 0.25 + x) * 2.5 * (h / height));
    for (let h = 0; h < height; h++) {
      const d = clamp(8 - (h * 4) / height);
      put(grid, stem(h), floor - h, { d, hue, sat: 55 });
      put(grid, stem(h) + 1, floor - h, { d, hue, sat: 55 });
    }
    // Rounded leaves, one side then the other.
    for (let h = 4; h <= height; h += 4) {
      const side = (h / 4) % 2 ? -1 : 1;
      blob(grid, stem(h) + (side > 0 ? 3 : -2), floor - h, 2.6, 1.4, () => ({ d: clamp(7 - (h * 3) / height), hue, sat: 55 }));
    }
  }

  const rocks = Math.max(1, Math.round(((2 + Math.floor(rand() * 3)) * COLS) / BASE.cols));
  for (let i = 0; i < rocks; i++) {
    const rx = 4 + Math.floor(rand() * 5);
    const ry = 3 + Math.floor(rand() * 3);
    const x = rx + Math.floor(rand() * Math.max(1, COLS - rx * 2));
    // The lower half is hidden in the sand, which leaves a dome.
    blob(grid, x, floor + 1, rx, ry, (r) => ({ d: clamp(7 - r * 3), hue: 230, sat: 8 }));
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
  // Version 2 bends the whole body instead of swapping between two tail frames.
  const frame = dead || version === 2 ? 0 : Math.floor(body.beat) % 2;
  const size = stage(fish, now);
  const { hue } = SPECIES[fish.species];
  // Version 1 has one colour per fish; version 2 brings its own colours per cell.
  let rows: readonly (readonly (Cell | null)[])[] =
    version === 2
      ? DELUXE[fish.species][size][frame as 0 | 1]
      : SPRITES[fish.species][size][frame as 0 | 1].map((line) =>
          [...line].map((char) => (char === "." ? null : { d: Number(char), hue, sat: 75 })),
        );
  if (dead) rows = [...rows].reverse(); // belly up

  const width = rows[0]?.length ?? 0;
  const smooth = version === 2 && !dead;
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
      const d = version === 2 && state === "healthy" ? cell.d : Math.max(3, clamp(cell.d - FADE[state]));
      const sat = dead ? 0 : state === "sick" ? Math.round(cell.sat * 0.45) : cell.sat;
      const col = Math.round(middle + (dx - middle) * squeeze * (forward ? 1 : -1));
      put(grid, Math.round(body.x) + col, Math.round(body.y) + dy + bend(dx), { d, hue: cell.hue, sat });
    });
  });
}

export function drawPellets(grid: Grid, pellets: Pellet[]): void {
  for (const p of pellets) blob(grid, Math.round(p.x), Math.round(p.y), 1.2, 1.2, () => ({ d: 8, hue: 25, sat: 70 }));
}
