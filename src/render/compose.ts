import { type Fish, SPECIES, health, stage } from "../sim/fish";
import { type Body, COLS, type Pellet, ROWS, SAND, WIDE } from "../sim/motion";
import { seeded } from "../sim/random";
import { SPRITES } from "./sprites";

export interface Cell {
  /** 0 is lightest, 9 is darkest. */
  d: number;
  hue: number;
  sat: number;
}

export type Grid = Cell[][];

/** How many shades a fish loses in each condition. */
const FADE = { healthy: 0, hungry: 1, sick: 3, dead: 0 } as const;

const clamp = (d: number) => Math.max(0, Math.min(9, Math.round(d)));

function put(grid: Grid, x: number, y: number, cell: Cell): void {
  const row = grid[y];
  if (row && x >= 0 && x < row.length) row[x] = cell;
}

/** Digits 0-2 by day, up to 3-5 at night. */
export function water(dark: number, seconds: number): Grid {
  const shift = Math.round(dark * 3);
  return Array.from({ length: ROWS }, (_, y) =>
    Array.from({ length: COLS }, (_, x) => {
      const wave = Math.sin(x * 0.35 + seconds * 0.5 + y * 0.9) + Math.sin(y * 0.6 - seconds * 0.3 + x * 0.12);
      const d = wave > 0.9 ? 1 : wave < -1.2 ? 2 : 0;
      return { d: d + shift, hue: 192, sat: 32 };
    }),
  );
}

/** Sand, plants and rocks, fixed for a given seed. */
export function decorate(grid: Grid, seed: number, seconds: number): void {
  const rand = seeded(seed);
  for (let y = ROWS - SAND; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) put(grid, x, y, { d: 3 + Math.floor(rand() * 3), hue: 42, sat: 55 });
  }

  const floor = ROWS - SAND - 1;
  const plants = Math.round(((4 + Math.floor(rand() * 4)) * COLS) / WIDE.cols);
  for (let i = 0; i < plants; i++) {
    const x = 2 + Math.floor(rand() * (COLS - 4));
    const height = 4 + Math.floor(rand() * 9);
    const hue = 100 + Math.floor(rand() * 60);
    for (let h = 0; h < height; h++) {
      const sway = Math.round(Math.sin(seconds * 0.8 + h * 0.5 + x) * (h / height));
      put(grid, x + sway, floor - h, { d: clamp(8 - (h * 4) / height), hue, sat: 55 });
    }
  }

  const rocks = Math.max(1, Math.round(((2 + Math.floor(rand() * 3)) * COLS) / WIDE.cols));
  for (let i = 0; i < rocks; i++) {
    const x = Math.floor(rand() * (COLS - 6));
    const width = 3 + Math.floor(rand() * 4);
    for (let dx = 0; dx < width; dx++) {
      put(grid, x + dx, floor, { d: 5 + Math.floor(rand() * 3), hue: 230, sat: 8 });
      if (dx > 0 && dx < width - 1) put(grid, x + dx, floor - 1, { d: 4 + Math.floor(rand() * 3), hue: 230, sat: 8 });
    }
  }
}

export function spriteSize(fish: Fish, now: number): { width: number; height: number } {
  const rows = SPRITES[stage(fish, now)][0];
  return { width: rows[0]?.length ?? 0, height: rows.length };
}

export function drawFish(grid: Grid, fish: Fish, body: Body, now: number, seconds: number): void {
  const state = health(fish, now);
  const dead = state === "dead";
  const frame = dead ? 0 : Math.floor(seconds * (state === "sick" ? 1 : 3) + fish.id) % 2;
  let rows = SPRITES[stage(fish, now)][frame as 0 | 1];
  if (dead) rows = [...rows].reverse(); // belly up
  const { hue } = SPECIES[fish.species];

  rows.forEach((line, dy) => {
    [...line].forEach((char, dx) => {
      if (char === ".") return;
      // Never fade below 3, so a fish stays visible against night water.
      const d = Math.max(3, clamp(Number(char) - FADE[state]));
      const col = body.vx >= 0 ? dx : line.length - 1 - dx;
      put(grid, Math.round(body.x) + col, Math.round(body.y) + dy, { d, hue, sat: dead ? 0 : state === "sick" ? 35 : 75 });
    });
  });
}

export function drawPellets(grid: Grid, pellets: Pellet[]): void {
  for (const p of pellets) put(grid, Math.round(p.x), Math.round(p.y), { d: 8, hue: 25, sat: 70 });
}
