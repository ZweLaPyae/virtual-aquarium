/**
 * Version 2 artwork: fish lit from above with their own colour patterns, and a reef
 * instead of plain plants. Digits still mean shade: higher is darker.
 */
import { type Species } from "../sim/fish";
import { BASE, COLS, ROWS, SAND } from "../sim/motion";
import { seeded } from "../sim/random";
import type { Cell, Grid } from "./compose";
import { SHAPES, SIZES } from "./sprites";
import type { Stage } from "../sim/fish";

export type Art = readonly (readonly (Cell | null)[])[];

const clamp = (d: number) => Math.max(0, Math.min(9, Math.round(d)));
const hueOf = (h: number) => ((Math.round(h) % 360) + 360) % 360;
const tone = (d: number, hue: number, sat: number): Cell => ({ d: clamp(d), hue: hueOf(hue), sat: Math.round(sat) });

/** Colour of one point of a fish. `fin` marks the thin parts. */
const SKIN: Record<Species, (u: number, v: number, d: number, fin: boolean) => Cell> = {
  goldfish: (u, v, d, fin) => tone(d, fin ? 28 + (0.4 - u) * 60 : 14 + v * 34, 88),
  neon(u, v, d, fin) {
    if (fin) return tone(d, 200, 55);
    if (Math.abs(v - 0.45) < 0.13) return tone(2, 182, 95); // the glowing stripe
    return v > 0.55 && u < 0.66 ? tone(d, 354, 85) : tone(d, 222, 75);
  },
  betta: (u, _v, d, fin) => tone(d, fin ? 275 + u * 100 : 350, 82),
  angel(u, _v, d, fin) {
    if (fin) return tone(d, 268, 48);
    return Math.floor(u * 9) % 3 === 0 ? tone(8, 250, 40) : tone(d - 2, 48, 30);
  },
  guppy(u, v, d, fin) {
    if (!fin) return tone(d, 168, 80);
    if (Math.hypot((u - 0.18) / 0.08, (v - 0.5) / 0.15) <= 1) return tone(7, 245, 85);
    return tone(d, 190 + (v - 0.5) * 230 + (0.4 - u) * 90, 88);
  },
};

function raster(species: Species, width: number, height: number, bend: number): Art {
  const shape = SHAPES[species];
  const at = (x: number, y: number) => {
    const u = (x + 0.5) / width;
    const v = (y + 0.5) / height - (u < 0.4 ? (bend * (0.4 - u)) / 0.4 : 0);
    return { u, v, base: x < 0 || y < 0 || x >= width || y >= height ? null : shape(u, v) };
  };
  const eyeX = Math.round(width * 0.84) - 1;
  const eyeY = Math.round(height * 0.42) - 1;
  const eye = width >= 16 ? 2 : 1;

  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const { u, v, base } = at(x, y);
      if (base === null) return null;
      if (x >= eyeX && x < eyeX + eye && y >= eyeY && y < eyeY + eye) {
        // A dark eye with one bright catchlight.
        return eye > 1 && x === eyeX + 1 && y === eyeY ? tone(0, 50, 30) : tone(9, 230, 25);
      }
      const rimTop = at(x, y - 1).base === null;
      const rimBottom = at(x, y + 1).base === null;
      const fin = base <= 4;
      let d: number;
      if (fin) {
        d = rimTop || rimBottom || at(x - 1, y).base === null ? 2 : base === 4 ? 5 : 3;
      } else {
        d = 3 + Math.abs(v - 0.4) * 9; // lit just above the middle
        if ((x + 2 * y) % 4 === 0) d += 1; // scales
        if (Math.hypot((u - 0.7) / 0.13, (v - 0.32) / 0.12) <= 1) d = 1; // shine
        if (rimTop) d = 2;
        else if (rimBottom) d = 7;
      }
      return SKIN[species](u, v, d, fin);
    }),
  );
}

export const DELUXE = Object.fromEntries(
  Object.entries(SIZES).map(([species, stages]) => [
    species,
    Object.fromEntries(
      Object.entries(stages).map(([stage, [w, h]]) => [
        stage,
        [raster(species as Species, w, h, 0), raster(species as Species, w, h, 0.09)],
      ]),
    ),
  ]),
) as unknown as Record<Species, Record<Stage, readonly [Art, Art]>>;

function put(grid: Grid, x: number, y: number, cell: Cell): void {
  const row = grid[Math.round(y)];
  const col = Math.round(x);
  if (row && col >= 0 && col < row.length) row[col] = cell;
}

/** Sand dunes, kelp, coral, anemones and lit rocks, fixed for a given seed. */
export function reef(grid: Grid, seed: number, seconds: number): void {
  const rand = seeded(seed);
  const floor = ROWS - SAND - 1;
  const count = (n: number) => Math.max(1, Math.round((n * COLS) / BASE.cols));
  const place = () => 6 + rand() * Math.max(1, COLS - 12);

  // Kelp: wavy ribbons, deep green at the root and golden at the tip.
  for (let i = count(5 + Math.floor(rand() * 3)); i > 0; i--) {
    const x = place();
    const height = 12 + Math.floor(rand() * 20);
    for (let h = 0; h < height; h++) {
      const t = h / height;
      const centre = x + Math.sin(seconds * 0.7 + h * 0.28 + x) * 3 * t;
      const half = 0.6 + 1.6 * Math.abs(Math.sin(h * 0.45 + x)) * (1 - t * 0.6);
      for (let dx = -Math.round(half); dx <= Math.round(half); dx++) {
        put(grid, centre + dx, floor - h, tone(dx === 0 ? 7 - t * 3 : 6 - t * 4, 172 - t * 100, 70));
      }
    }
  }

  // Rocks, lit from the upper left with moss on top.
  for (let i = count(3 + Math.floor(rand() * 2)); i > 0; i--) {
    const rx = 5 + Math.floor(rand() * 6);
    const ry = 4 + Math.floor(rand() * 3);
    const cx = Math.round(place());
    for (let dy = -ry; dy <= 1; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        if (Math.hypot(dx / rx, dy / ry) > 1) continue;
        const light = Math.hypot((dx + rx * 0.35) / rx, (dy + ry * 0.7) / ry);
        const moss = dy / ry < -0.6 && (dx + dy) % 3 !== 0;
        put(grid, cx + dx, floor + 1 + dy, moss ? tone(3 + light * 3, 135, 45) : tone(3 + light * 4, 222, 16));
      }
    }
  }

  // Coral: branches that fork on the way up and end in pale tips.
  const branch = (x: number, y: number, angle: number, length: number, hue: number) => {
    for (let s = 0; s < length; s++) {
      const bx = x + Math.sin(angle) * s;
      const by = y - Math.cos(angle) * s;
      const d = length < 5 && s >= length - 2 ? 1 : 6 - (s / length) * 3;
      put(grid, bx, by, tone(d, hue, 78));
      if (length >= 6) put(grid, bx + 1, by, tone(d + 1, hue, 78));
    }
    if (length < 5) return;
    const x2 = x + Math.sin(angle) * (length - 1);
    const y2 = y - Math.cos(angle) * (length - 1);
    branch(x2, y2, angle - 0.55, length * 0.68, hue + 6);
    branch(x2, y2, angle + 0.55, length * 0.68, hue + 6);
  };
  const corals = [345, 18, 288];
  for (let i = count(3); i > 0; i--) branch(place(), floor + 1, (rand() - 0.5) * 0.3, 7 + rand() * 3, corals[i % 3]!);

  // Anemones: soft tentacles with glowing tips.
  for (let i = count(2 + Math.floor(rand() * 2)); i > 0; i--) {
    const x = place();
    const hue = rand() < 0.5 ? 312 : 190;
    for (let t = -4; t <= 4; t++) {
      const length = 8 - Math.abs(t) * 0.6;
      for (let s = 0; s < length; s++) {
        const curl = Math.sin(seconds * 1.4 + t + s * 0.5) * (s / length) * 1.5;
        put(grid, x + t * (1 + s * 0.16) + curl, floor - s, tone(s >= length - 1 ? 1 : 7 - s * 0.6, hue + s * 5, 75));
      }
    }
  }

  // Sand in soft dunes, with bright grains and a few pebbles.
  const grain = seeded(seed + 7);
  for (let x = 0; x < COLS; x++) {
    const top = Math.round(ROWS - SAND - Math.max(0, Math.sin(x * 0.09 + (seed % 10)) * 2));
    for (let y = top; y < ROWS; y++) {
      const roll = grain();
      const d = y === top ? 2 : roll > 0.96 ? 1 : 3 + (y - top) * 0.7 + (roll < 0.3 ? 1 : 0);
      put(grid, x, y, roll < 0.015 ? tone(3, 340, 45) : tone(d, 40, 52));
    }
  }
}

/** Specks of light drifting in the water. */
export function sparkles(grid: Grid, seed: number, seconds: number): void {
  const rand = seeded(seed + 13);
  const depth = Math.max(1, ROWS - SAND - 4);
  for (let i = Math.round((COLS * ROWS) / 500); i > 0; i--) {
    const x = rand() * COLS + Math.sin(seconds * 0.3 + i) * 2;
    const y = (rand() * depth + seconds * (0.2 + rand() * 0.5)) % depth;
    if (Math.sin(seconds * 1.5 + i * 1.7) > 0.3) put(grid, x, y, tone(2, i % 3 ? 190 : 48, 70));
  }
}

/** Small faint fish far behind the glass, which give the tank depth. */
export function distantSchool(grid: Grid, seed: number, seconds: number): void {
  const rand = seeded(seed + 29);
  const shape = ["#..##.", ".#####", "#..##."];
  const span = COLS + 40;
  for (let school = 0; school < 2; school++) {
    const speed = 1.5 + rand() * 2;
    const direction = school % 2 ? -1 : 1;
    const top = ROWS * (0.12 + rand() * 0.45);
    const start = rand() * span;
    for (let i = 0; i < 6; i++) {
      const travelled = (((start + seconds * speed + i * 7 + rand() * 4) % span) + span) % span;
      const x = direction > 0 ? travelled - 20 : COLS + 20 - travelled;
      const y = top + rand() * 12 + Math.sin(seconds * 0.8 + i) * 1.2;
      shape.forEach((line, dy) => {
        [...line].forEach((char, dx) => {
          if (char !== "#") return;
          put(grid, x + (direction > 0 ? dx : line.length - 1 - dx), y + dy, { d: 4, hue: 200, sat: 40, far: true });
        });
      });
    }
  }
}

/** Moving patches of light on the sand, as cast by ripples on the surface. */
export function caustics(grid: Grid, seconds: number): void {
  for (let y = Math.max(0, ROWS - SAND - 3); y < ROWS; y++) {
    grid[y]?.forEach((cell, x) => {
      if (cell.hue !== 40) return; // sand only
      const wave = Math.sin(x * 0.21 + seconds * 0.9 + Math.sin(y * 0.8 + seconds * 0.5) * 2) + Math.sin(x * 0.12 - seconds * 0.6);
      if (wave > 1.25) grid[y]![x] = { ...cell, d: Math.max(0, cell.d - 2) };
    });
  }
}

export interface Ripple {
  x: number;
  y: number;
  /** Seconds since the food touched the water. */
  age: number;
}
export const RIPPLE_SECONDS = 0.9;

/** Rings that spread and fade where food lands. */
export function drawRipples(grid: Grid, ripples: readonly Ripple[]): void {
  for (const { x, y, age } of ripples) {
    const radius = 1 + age * 9;
    const points = Math.ceil(radius * 6);
    for (let i = 0; i < points; i++) {
      const angle = (i / points) * Math.PI * 2;
      put(grid, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 0.6, tone(age < 0.45 ? 1 : 4, 190, 60));
    }
  }
}
