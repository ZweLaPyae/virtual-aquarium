/**
 * Version 2: an ink painting on paper. Most of the water is left nearly blank, and
 * the digit works like ink: the higher it is, the more pigment.
 */
import type { Species, Stage } from "../sim/fish";
import { BASE, COLS, ROWS, SAND } from "../sim/motion";
import { seeded } from "../sim/random";
import type { Art } from "./deluxe";
import type { Cell, Grid } from "./compose";
import { SHAPES, SIZES } from "./sprites";

const clamp = (d: number) => Math.max(0, Math.min(9, Math.round(d)));
const ink = (d: number, hue: number, sat: number): Cell => ({ d: clamp(d), hue: Math.round(hue), sat: Math.round(sat) });
const faint = (d: number, hue: number, sat: number): Cell => ({ ...ink(d, hue, sat), far: true });

/** Each species is painted in one traditional pigment, with a second colour as an accent. */
const PIGMENT: Record<Species, (u: number, v: number, d: number, fin: boolean) => Cell> = {
  // Vermilion koi with patches of bare paper.
  goldfish: (u, v, d, fin) =>
    !fin && Math.sin(u * 17) + Math.sin(v * 9 + u * 6) > 1.1 ? ink(2, 30, 12) : ink(d, fin ? 20 : 8, 82),
  neon: (u, v, d, fin) => (!fin && v > 0.52 && u < 0.7 ? ink(d + 1, 8, 80) : ink(d, 224, 62)),
  betta: (u, _v, d, fin) => ink(d, fin ? 330 - (0.6 - u) * 60 : 342, 62),
  // Black ink with bold stripes.
  angel: (u, _v, d, fin) => ink(!fin && Math.floor(u * 9) % 3 === 0 ? 9 : d - 1, 228, 9),
  guppy: (u, v, d, fin) =>
    fin && Math.hypot((u - 0.18) / 0.09, (v - 0.5) / 0.16) <= 1 ? ink(5, 8, 82) : ink(d, 168, 55),
};

function raster(species: Species, width: number, height: number): Art {
  const shape = SHAPES[species];
  const base = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? null : shape((x + 0.5) / width, (y + 0.5) / height);
  const eyeX = Math.round(width * 0.84) - 1;
  const eyeY = Math.round(height * 0.42) - 1;
  const eye = width >= 16 ? 2 : 1;

  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const b = base(x, y);
      if (b === null) return null;
      const u = (x + 0.5) / width;
      const v = (y + 0.5) / height;
      if (x >= eyeX && x < eyeX + eye && y >= eyeY && y < eyeY + eye) {
        return eye > 1 && x === eyeX + 1 && y === eyeY ? ink(0, 40, 10) : ink(9, 230, 20);
      }
      const fin = b <= 4;
      // A wash: heavy ink along the back, thinning to the belly. Fins fade towards their tips.
      let d = fin ? 2 + u * 4 : 8 - v * 6;
      if (!fin && (base(x, y - 1) === null || base(x, y + 1) === null || base(x + 1, y) === null)) d = 8; // outline
      else if (fin && (x * 7 + y * 13) % 11 === 0) d = 1; // dry brush
      return PIGMENT[species](u, v, d, fin);
    }),
  );
}

export const INK = Object.fromEntries(
  Object.entries(SIZES).map(([species, stages]) => [
    species,
    Object.fromEntries(Object.entries(stages).map(([stage, [w, h]]) => [stage, raster(species as Species, w, h)])),
  ]),
) as unknown as Record<Species, Record<Stage, Art>>;

function put(grid: Grid, x: number, y: number, cell: Cell): void {
  const row = grid[Math.round(y)];
  const col = Math.round(x);
  if (row && col >= 0 && col < row.length) row[col] = cell;
}

/** Fills an ellipse; `cell` gets the position within it, from -1 to 1. */
function oval(grid: Grid, cx: number, cy: number, rx: number, ry: number, cell: (dx: number, dy: number) => Cell | null): void {
  for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const value = cell(dx, dy);
      if (value) put(grid, x, y, value);
    }
  }
}

/** Blank paper with a few slow brush lines for currents. */
export function inkWater(seconds: number): Grid {
  const lines = Array.from({ length: Math.max(3, Math.round(ROWS / 16)) }, (_, k) => (ROWS * (k + 0.5)) / Math.max(3, Math.round(ROWS / 16)));
  return Array.from({ length: ROWS }, (_, y) =>
    Array.from({ length: COLS }, (_, x) => {
      let d = 0;
      lines.forEach((base, k) => {
        const line = base + Math.sin(x * 0.055 + seconds * 0.22 + k * 2.1) * 3.5 + Math.sin(x * 0.13 - seconds * 0.15 + k);
        // Strokes break off and resume, like a brush running dry.
        if (Math.abs(y - line) < 0.6 && Math.sin(x * 0.045 - seconds * 0.3 + k * 4) > -0.1) d = 3;
      });
      return { d, hue: 212, sat: 35, water: true };
    }),
  );
}

/** Sun or moon, hills, stones, reeds, lily pads and what drifts between them. */
export function inkScene(grid: Grid, seed: number, seconds: number, night: boolean): void {
  const rand = seeded(seed);
  const floor = ROWS - SAND;
  const count = (n: number) => Math.max(1, Math.round((n * COLS) / BASE.cols));

  // A red sun by day, a pale moon by night.
  const radius = Math.max(5, Math.min(COLS, ROWS) * 0.11);
  oval(grid, COLS * 0.72, ROWS * 0.27, radius * 1.25, radius, (dx, dy) =>
    night ? faint(1 + Math.hypot(dx + 0.3, dy + 0.3), 48, 45) : faint(3 + Math.hypot(dx, dy), 8, 78),
  );

  // Two ranges of hills far away, the nearer one darker.
  [0.2, 0.11].forEach((tall, layer) => {
    const phase = rand() * 10;
    for (let x = 0; x < COLS; x++) {
      const wave = Math.abs(Math.sin(x * (0.025 + layer * 0.02) + phase)) + 0.25 * Math.sin(x * 0.11 + phase);
      const top = Math.round(floor - ROWS * tall * wave - 2);
      for (let y = Math.max(0, top); y < floor; y++) {
        // Ink pools at the ridge and fades into mist below.
        const d = 5 + layer * 2 - (y - top) * 0.45;
        if (d > 0.5) put(grid, x, y, faint(d, 218, 18));
      }
    }
  });

  // Reeds: jointed stalks with single-stroke leaves.
  for (let i = count(5); i > 0; i--) {
    const x = 4 + rand() * (COLS - 8);
    const height = 14 + Math.floor(rand() * 20);
    const sway = (h: number) => x + Math.sin(seconds * 0.6 + x + h * 0.08) * 2.5 * (h / height) ** 2;
    for (let h = 0; h < height; h++) put(grid, sway(h), floor - h, ink(h % 7 === 0 ? 9 : 6, 150, 28));
    for (let h = 7; h < height; h += 7) {
      const side = (h / 7) % 2 ? 1 : -1;
      for (let s = 1; s < 8; s++) {
        const thick = s > 1 && s < 6 ? 2 : 1;
        for (let t = 0; t < thick; t++) put(grid, sway(h) + side * s, floor - h - s * 0.55 + t, ink(8 - s * 0.7, 140, 34));
      }
    }
  }

  // River stones, outlined like brush work.
  for (let i = count(4); i > 0; i--) {
    const rx = 5 + rand() * 7;
    const ry = 3 + rand() * 3;
    oval(grid, 6 + rand() * (COLS - 12), floor, rx, ry, (dx, dy) =>
      dx * dx + dy * dy > 0.7 ? ink(8, 225, 8) : ink(3 + (dx + dy + 1) * 1.5, 225, 8),
    );
  }

  // The bed: a few loose strokes rather than solid sand.
  const grain = seeded(seed + 3);
  for (let y = floor; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const roll = grain();
      if (y === floor) put(grid, x, y, ink(roll > 0.5 ? 6 : 4, 32, 30));
      else if (roll > 0.72) put(grid, x, y, ink(2 + roll * 2, 32, 30));
    }
  }

  // Lily pads floating on the surface, some carrying a lotus.
  for (let i = 0; i < count(4); i++) {
    const x = COLS * ((i + 0.3 + rand() * 0.4) / count(4));
    const rx = 6 + rand() * 4;
    const y = 11 + rand() * 2 + Math.sin(seconds * 0.7 + i * 2) * 0.8;
    oval(grid, x, y, rx, 2.4, (dx, dy) => (dx > 0.1 && Math.abs(dy) < dx * 0.5 ? null : ink(4 + (dx * dx + dy * dy) * 3, 138, 40)));
    if (i % 2 === 0) {
      for (const [ox, oy, d] of [[-3, -2, 3], [0, -3, 4], [3, -2, 3]] as const) {
        oval(grid, x + ox, y + oy, 1.6, 2.2, (_dx, dy) => ink(d - dy, 338, 68));
      }
      put(grid, x, y - 2, ink(3, 45, 90));
    }
  }

  // Air rings drawn in one stroke that does not quite close.
  for (let i = count(5); i > 0; i--) {
    const x = 4 + rand() * (COLS - 8);
    const rise = (seconds * (3 + rand() * 2) + rand() * 100) % (floor + 6);
    if (rise > floor) continue;
    const r = 1.2 + rand() * 1.6;
    oval(grid, x + Math.sin(rise * 0.25) * 2, floor - rise, r, r, (dx, dy) =>
      dx * dx + dy * dy > 0.4 && !(dx > 0.2 && dy < -0.2) ? ink(4, 215, 25) : null,
    );
  }

  // Petals sink by day; fireflies blink by night.
  for (let i = Math.round((COLS * ROWS) / 900); i > 0; i--) {
    const x = rand() * COLS + Math.sin(seconds * 0.5 + i) * 3;
    const y = (rand() * floor + seconds * (night ? -0.3 : 0.9) + floor * 1000) % floor;
    if (night) {
      if (Math.sin(seconds * 2 + i * 2.3) > 0) put(grid, x, y, ink(2, 58, 95));
    } else {
      put(grid, x, y, ink(4, 338, 70));
      put(grid, x + 1, y, ink(3, 338, 70));
    }
  }
}
