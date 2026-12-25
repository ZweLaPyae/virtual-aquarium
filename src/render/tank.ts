/**
 * Version 2: a planted aquarium in a room. Black backing, a lamp on top, gravel,
 * driftwood, plants and the equipment a home tank has.
 */
import { BASE, COLS, ROWS, SAND } from "../sim/motion";
import { seeded } from "../sim/random";
import type { Sky } from "../sim/sky";
import type { Cell, Grid } from "./compose";

const clamp = (d: number) => Math.max(0, Math.min(9, Math.round(d)));
const tone = (d: number, hue: number, sat: number): Cell => ({ d: clamp(d), hue: Math.round(hue), sat: Math.round(sat) });

function put(grid: Grid, x: number, y: number, cell: Cell): void {
  const row = grid[Math.round(y)];
  const col = Math.round(x);
  if (row && col >= 0 && col < row.length) row[col] = cell;
}

/** How much each sky darkens the water. */
const DIM: Record<Sky, number> = { clear: 0, cloudy: 1, rain: 1, storm: 2 };

/** Clear fresh water, brightest in soft beams under the lamp. Dull weather takes the beams away. */
export function tankWater(seconds: number, sky: Sky = "clear"): Grid {
  const dim = DIM[sky];
  return Array.from({ length: ROWS }, (_, y) => {
    const depth = y / ROWS;
    return Array.from({ length: COLS }, (_, x) => {
      const across = (x - COLS / 2) / COLS;
      // Beams fan out from the lamp and shimmer slowly.
      const fan = across / (0.35 + depth);
      const beam = Math.sin(fan * 23 + Math.sin(seconds * 0.35) * 1.5) + Math.sin(fan * 11 - seconds * 0.25);
      // Dotted at the edges, so the beams have no hard outline.
      const lit = !dim && Math.abs(across) < 0.22 + depth * 0.3 && beam - depth > (x + y) % 2 * 0.6 + 0.5;
      return { d: lit ? 2 : (depth < 0.45 ? 3 : 4) + dim, hue: dim ? 196 : 176, sat: dim ? 30 : 45, water: true };
    });
  });
}

/** Plants, wood, stones, gravel and equipment, fixed for a given seed. */
export function tankScene(grid: Grid, seed: number, seconds: number): void {
  const rand = seeded(seed);
  const floor = ROWS - SAND - 1;
  const count = (n: number) => Math.max(1, Math.round((n * COLS) / BASE.cols));
  // Held down by the width too, so plants do not fill a narrow phone screen.
  const tall = Math.max(10, Math.min(ROWS * 0.46, COLS * 0.4));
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

  driftwood(grid, COLS * (0.36 + rand() * 0.1), floor - 1, Math.min(COLS * 0.3, ROWS * 0.36));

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

/** A root with forking branches, standing in front of the back plants. */
function driftwood(grid: Grid, x: number, y: number, reach: number): void {
  const wood = new Map<string, { x: number; y: number; d: number }>();
  /** A tapering branch; returns the point 55% along it, where the next one forks. */
  const limb = (fromX: number, fromY: number, angle: number, length: number, width: number) => {
    let px = fromX;
    let py = fromY;
    let fork = { x: px, y: py };
    for (let s = 0; s < length; s++) {
      const t = s / length;
      const lean = angle + Math.sin(s * 0.2 + angle * 5) * 0.28;
      px += Math.sin(lean);
      py -= Math.cos(lean) * 0.8;
      const r = Math.max(0.5, (width / 2) * (1 - t * 0.85));
      for (let dy = -Math.floor(r); dy <= Math.floor(r); dy++) {
        for (let dx = -Math.floor(r); dx <= Math.floor(r); dx++) {
          if (dx * dx + dy * dy > r * r + 0.5) continue;
          const col = Math.round(px + dx);
          const row = Math.round(py + dy);
          // Lit from above, with streaks of bark along the grain.
          wood.set(`${col},${row}`, { x: col, y: row, d: 5 + (dy / r) * 2 + ((s + dx * 3) % 7 === 0 ? 2 : 0) });
        }
      }
      if (s === Math.floor(length * 0.55)) fork = { x: px, y: py };
    }
    return fork;
  };

  // A short thick stump, then thin branches spread wide enough to see water between them.
  const stump = limb(x, y, 0.1, reach * 0.3, 8);
  const left = limb(stump.x, stump.y, -1.25, reach * 1.05, 4.5);
  const right = limb(stump.x, stump.y, 1.15, reach * 1.2, 4.5);
  const trunk = limb(stump.x, stump.y, -0.2, reach * 1.1, 4.5);
  limb(left.x, left.y, -0.45, reach * 0.55, 2.5);
  limb(right.x, right.y, 0.35, reach * 0.7, 2.5);
  limb(trunk.x, trunk.y, 0.55, reach * 0.55, 2);

  // Clear water around the wood, so its outline stands out from the leaves behind.
  for (const cell of wood.values()) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, -2]] as const) {
      if (!wood.has(`${cell.x + dx},${cell.y + dy}`)) put(grid, cell.x + dx, cell.y + dy, { d: 4, hue: 176, sat: 45, water: true });
    }
  }
  for (const cell of wood.values()) {
    const top = !wood.has(`${cell.x},${cell.y - 1}`);
    const moss = top && Math.sin(cell.x * 0.45) > 0.25;
    put(grid, cell.x, cell.y, moss ? tone(3 + (cell.x % 3), 96, 60) : tone(cell.d, 30, 44));
    if (moss && cell.x % 2 === 0) put(grid, cell.x, cell.y - 1, tone(3, 90, 62));
  }
}

/** Waterline, filter outlet, heater and air stone. */
function equipment(grid: Grid, seconds: number): void {
  const floor = ROWS - SAND - 1;

  // The surface: a bright line that ripples where you see it through the glass.
  for (let x = 0; x < COLS; x++) {
    const y = 1.4 + Math.sin(x * 0.12 + seconds * 1.6) * 0.7 + Math.sin(x * 0.31 - seconds) * 0.4;
    put(grid, x, y, tone(Math.sin(x * 0.4 + seconds * 2) > 0.6 ? 0 : 2, 180, 40));
  }

  // Filter: a canister on the right wall with a slotted intake pipe and a spout.
  const pipe = COLS - 7;
  const depth = Math.round(ROWS * 0.5);
  const metal = (x: number, y: number, d: number) => put(grid, x, y, tone(d, 210, 14));
  for (let y = 0; y < depth; y++) {
    const slot = y > depth - 9 && y % 2 === 0;
    metal(pipe, y, 7);
    metal(pipe + 1, y, slot ? 9 : 3);
    metal(pipe + 2, y, 7);
  }
  for (let y = 6; y < 17; y++) {
    for (let x = 1; x < 6; x++) metal(pipe + x, y, y === 6 || y === 16 || x === 5 ? 8 : 4);
  }
  put(grid, pipe + 3, 8, tone(1, 140, 80));
  for (let x = 1; x < 8; x++) {
    metal(pipe - x, 9, 3);
    metal(pipe - x, 10, 5);
    metal(pipe - x, 11, 8);
  }

  for (let i = 0; i < 26; i++) {
    const travel = (seconds * 16 + i * 1.7) % 30;
    const y = 10 + (i % 3) + (travel / 30) ** 2 * 7 + Math.sin(travel * 0.6 + i) * 0.6;
    put(grid, pipe - 8 - travel, y, tone(1 + travel / 10, 185, 45));
  }

  // Heater: a capped glass tube on the left, with a red element and a pilot light.
  const top = Math.round(ROWS * 0.3);
  const bottom = Math.round(ROWS * 0.6);
  for (let y = top; y < bottom; y++) {
    const cap = y < top + 4 || y > bottom - 4;
    for (let x = 3; x < 8; x++) {
      const edge = x === 3 || x === 7;
      put(grid, x, y, cap ? tone(edge ? 9 : 7, 210, 14) : edge ? tone(3, 190, 25) : tone(x === 5 && y % 2 === 0 ? 4 : 7, 8, 70));
    }
    // Suction cups holding it to the glass.
    if (y === top + 6 || y === bottom - 7) for (const x of [1, 2]) put(grid, x, y, tone(5, 210, 14));
  }
  put(grid, 5, top + 1, tone(Math.sin(seconds * 1.2) > 0 ? 0 : 5, 36, 95));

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

/** Rain streaking down from the surface, heavier and deeper in a storm. */
export function rainfall(grid: Grid, sky: Sky, seconds: number): void {
  if (sky !== "rain" && sky !== "storm") return;
  const drops = Math.round(COLS * (sky === "storm" ? 0.45 : 0.25));
  const reach = ROWS * (sky === "storm" ? 0.3 : 0.2);
  for (let i = 0; i < drops; i++) {
    const t = (seconds * (1.1 + (i % 5) * 0.09) + i * 0.618) % 1;
    const x = ((i * 0.754877) % 1) * COLS;
    // A bright head with a fading tail.
    for (let tail = 0; tail < 4; tail++) put(grid, x, t * reach - tail, tone(tail, 200, 45));
  }
}
