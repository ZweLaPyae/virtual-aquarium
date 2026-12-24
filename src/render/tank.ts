/**
 * Version 2: a planted aquarium in a room. Black backing, a lamp on top, gravel,
 * driftwood, plants and the equipment a home tank has.
 */
import { BASE, COLS, ROWS, SAND } from "../sim/motion";
import { seeded } from "../sim/random";
import type { Cell, Grid } from "./compose";

const clamp = (d: number) => Math.max(0, Math.min(9, Math.round(d)));
const tone = (d: number, hue: number, sat: number): Cell => ({ d: clamp(d), hue: Math.round(hue), sat: Math.round(sat) });

function put(grid: Grid, x: number, y: number, cell: Cell): void {
  const row = grid[Math.round(y)];
  const col = Math.round(x);
  if (row && col >= 0 && col < row.length) row[col] = cell;
}

/** Clear fresh water, brightest in soft beams under the lamp. */
export function tankWater(seconds: number): Grid {
  return Array.from({ length: ROWS }, (_, y) => {
    const depth = y / ROWS;
    return Array.from({ length: COLS }, (_, x) => {
      const across = (x - COLS / 2) / COLS;
      // Beams fan out from the lamp and shimmer slowly.
      const fan = across / (0.35 + depth);
      const beam = Math.sin(fan * 23 + Math.sin(seconds * 0.35) * 1.5) + Math.sin(fan * 11 - seconds * 0.25);
      // Dotted at the edges, so the beams have no hard outline.
      const lit = Math.abs(across) < 0.22 + depth * 0.3 && beam - depth > (x + y) % 2 * 0.6 + 0.5;
      return { d: lit ? 2 : depth < 0.45 ? 3 : 4, hue: 176, sat: 45, water: true };
    });
  });
}

/** Plants, wood, stones, gravel and equipment, fixed for a given seed. */
export function tankScene(grid: Grid, seed: number, seconds: number): void {
  const rand = seeded(seed);
  const floor = ROWS - SAND - 1;
  const count = (n: number) => Math.max(1, Math.round((n * COLS) / BASE.cols));
  const tall = Math.max(10, ROWS * 0.5);
  /** A spot along the tank, leaving the middle more open for swimming. */
  const side = (i: number) => {
    const t = rand() * 0.32;
    return 4 + (i % 2 ? 1 - t : t) * (COLS - 8);
  };

  // Back row: long grass-like ribbons that lean with the current.
  for (let i = count(14); i > 0; i--) {
    const x = side(i);
    const height = tall * (0.5 + rand() * 0.5);
    const phase = rand() * 6;
    for (let h = 0; h < height; h++) {
      const t = h / height;
      const sway = Math.sin(seconds * 0.8 + phase + h * 0.09) * 3 * t - 3 * t * t;
      put(grid, x + sway, floor - h, tone(8 - t * 4, 108 - t * 22, 62));
      if (t < 0.8) put(grid, x + sway + 1, floor - h, tone(9 - t * 4, 108 - t * 22, 62));
    }
  }

  // Red stem plants: pairs of small leaves up a thin stalk, redder towards the light.
  for (let i = count(5); i > 0; i--) {
    const x = side(i);
    const height = tall * (0.35 + rand() * 0.3);
    for (let h = 0; h < height; h++) {
      const t = h / height;
      const cx = x + Math.sin(seconds * 0.9 + x + h * 0.15) * 1.5 * t;
      const hue = t < 0.4 ? 90 - t * 60 : 22 - t * 26;
      put(grid, cx, floor - h, tone(7 - t * 3, hue, 70));
      if (h % 3 === 0 && h > 1) {
        for (let s = 1; s <= 2; s++) {
          put(grid, cx - s, floor - h - s * 0.5, tone(6 - t * 4 + s, hue, 76));
          put(grid, cx + s, floor - h - s * 0.5, tone(6 - t * 4 + s, hue, 76));
        }
      }
    }
  }

  // Driftwood: a thick forked trunk with moss on its upper side.
  const limb = (x: number, y: number, angle: number, length: number, width: number) => {
    for (let s = 0; s < length; s++) {
      const bend = angle + Math.sin(s * 0.18 + x) * 0.25;
      const bx = x + Math.sin(bend) * s;
      const by = y - Math.cos(bend) * s * 0.7;
      const w = Math.max(1, Math.round(width * (1 - s / length / 1.4)));
      for (let t = 0; t < w; t++) {
        const bark = (s + t * 3) % 9 === 0 ? 2 : 0;
        put(grid, bx, by + t, tone(4 + (t / w) * 4 + bark, 32, 40));
        put(grid, bx + 1, by + t, tone(4 + (t / w) * 4 + bark, 32, 40));
      }
      if ((s * 7) % 5 < 2 && s > 3) {
        put(grid, bx, by - 1, tone(4 + (s % 3), 96, 58));
        if (s % 4 === 0) put(grid, bx + 1, by - 2, tone(3, 90, 60));
      }
    }
  };
  const root = COLS * (0.3 + rand() * 0.12);
  const reach = Math.min(COLS * 0.3, tall);
  limb(root, floor - 4, -0.9, reach * 0.8, 7);
  limb(root, floor - 4, 0.75, reach, 9);
  limb(root + reach * 0.35, floor - reach * 0.25, 0.15, reach * 0.55, 5);

  // Broad-leaf plants: rosettes of pointed leaves with a pale midrib.
  for (let i = count(5); i > 0; i--) {
    const x = side(i);
    const size = 8 + rand() * 7;
    for (let leaf = -3; leaf <= 3; leaf++) {
      const angle = leaf * 0.36 + Math.sin(seconds * 0.7 + leaf + x) * 0.05;
      const length = size * (1.2 - Math.abs(leaf) * 0.12);
      for (let s = 0; s < length; s++) {
        const t = s / length;
        const lx = x + Math.sin(angle) * s;
        const ly = floor - Math.cos(angle) * s + Math.abs(leaf) * t * t * 3;
        const half = Math.round(Math.sin(t * Math.PI) * 1.6);
        for (let w = -half; w <= half; w++) {
          put(grid, lx + w, ly, tone(w === 0 ? 3 + (1 - t) * 3 : 5 + (1 - t) * 2 + Math.abs(leaf % 2), 128, 58));
        }
      }
    }
  }

  // Stones with lit tops and dark seams.
  for (let i = count(5); i > 0; i--) {
    const rx = 3 + rand() * 5;
    const ry = 2 + rand() * 4;
    const cx = 6 + rand() * (COLS - 12);
    for (let dy = -Math.round(ry); dy <= 0; dy++) {
      for (let dx = -Math.round(rx); dx <= Math.round(rx); dx++) {
        if (Math.abs(dx / rx) + Math.abs(dy / ry) > 1.25) continue;
        const seam = (dx * 3 + dy * 5) % 7 === 0;
        put(grid, cx + dx, floor + 1 + dy, tone(3 + ((dy + ry) / ry) * 4 + (seam ? 2 : 0), 205, 12));
      }
    }
  }

  // Gravel heaped higher at the sides, as planted tanks are laid out.
  const grain = seeded(seed + 7);
  for (let x = 0; x < COLS; x++) {
    const edge = Math.abs(x / COLS - 0.5) * 2;
    const top = Math.round(ROWS - SAND - edge * edge * 3 - Math.sin(x * 0.23 + (seed % 7)) * 0.6);
    for (let y = top; y < ROWS; y++) {
      const roll = grain();
      const d = 3 + (y - top) * 0.6 + (roll < 0.35 ? 2 : 0);
      put(grid, x, y, roll > 0.8 ? tone(d + 1, 210, 8) : tone(d, roll > 0.55 ? 28 : 40, 42));
    }
  }

  // A carpet of tiny leaves along the front.
  for (let x = 0; x < COLS; x++) {
    const tuft = Math.sin(x * 0.17 + seed) + Math.sin(x * 0.053);
    if (tuft < 0.3) continue;
    for (let h = 0; h < tuft * 1.8; h++) put(grid, x, ROWS - SAND - h, tone(3 + ((x + h) % 3), 88 + (x % 4) * 6, 66));
  }

  equipment(grid, seconds);
}

/** Waterline, filter outlet, heater and air stone. */
function equipment(grid: Grid, seconds: number): void {
  const floor = ROWS - SAND - 1;

  // The surface: a bright line that ripples where you see it through the glass.
  for (let x = 0; x < COLS; x++) {
    const y = 1.4 + Math.sin(x * 0.12 + seconds * 1.6) * 0.7 + Math.sin(x * 0.31 - seconds) * 0.4;
    put(grid, x, y, tone(Math.sin(x * 0.4 + seconds * 2) > 0.6 ? 0 : 2, 180, 40));
  }

  // Filter: an intake pipe on the right and a spout pushing water across.
  const pipe = COLS - 6;
  const depth = Math.round(ROWS * 0.55);
  for (let y = 0; y < depth; y++) {
    for (let w = 0; w < 2; w++) put(grid, pipe + w, y, tone(y > depth - 7 && y % 2 ? 9 : 5 + w * 2, 215, 10));
  }
  for (let x = 0; x < 6; x++) for (let w = 0; w < 2; w++) put(grid, pipe - x, 10 + w, tone(5 + w * 2, 215, 10));
  for (let i = 0; i < 26; i++) {
    const travel = (seconds * 16 + i * 1.7) % 30;
    const y = 10 + (i % 3) + (travel / 30) ** 2 * 7 + Math.sin(travel * 0.6 + i) * 0.6;
    put(grid, pipe - 6 - travel, y, tone(1 + travel / 10, 185, 45));
  }

  // Heater: a glass tube on the left with its amber pilot light.
  const top = Math.round(ROWS * 0.3);
  const bottom = Math.round(ROWS * 0.62);
  for (let y = top; y < bottom; y++) {
    const cap = y < top + 3 || y > bottom - 3;
    put(grid, 2, y, tone(cap ? 8 : 4, 210, 12));
    put(grid, 3, y, cap ? tone(9, 210, 12) : tone(y % 3 === 0 ? 3 : 6, 12, 55));
  }
  put(grid, 2, top - 1, tone(Math.sin(seconds * 1.2) > 0 ? 1 : 5, 36, 90));

  // Air stone: a steady column of bubbles that widens as it rises.
  const stone = Math.round(COLS * 0.86);
  for (let x = -3; x <= 3; x++) put(grid, stone + x, floor, tone(6 + Math.abs(x % 2), 210, 18));
  for (let i = 0; i < 34; i++) {
    const t = (seconds * (0.22 + (i % 5) * 0.012) + i * 0.0618 * 7) % 1;
    const x = stone + Math.sin(t * 17 + i) * (0.8 + t * 4);
    const y = floor - 1 - t * (floor - 3);
    put(grid, x, y, tone(i % 4 ? 2 : 0, 188, 35));
    if (i % 6 === 0) put(grid, x + 1, y, tone(3, 188, 35));
  }
}
