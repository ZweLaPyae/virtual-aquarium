import { type Fish, type Health, health } from "./fish";

/** Narrow screens get fewer, taller columns, so each digit stays readable. */
export const WIDE = { cols: 64, rows: 32 } as const;
export const NARROW = { cols: 32, rows: 36 } as const;
export const NARROW_BELOW_PX = 600;

export let COLS: number = WIDE.cols;
export let ROWS: number = WIDE.rows;

export function setTankSize(size: { cols: number; rows: number }): void {
  COLS = size.cols;
  ROWS = size.rows;
}
/** Rows of sand at the bottom. */
export const SAND = 2;

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds before this fish wants another pellet. */
  full: number;
}

export interface Pellet {
  x: number;
  y: number;
  /** Seconds spent resting on the sand. */
  rest: number;
}

const SPEED: Record<Health, number> = { healthy: 4, hungry: 3, sick: 1.2, dead: 0 };
const SINK = 2;
/** Long enough that one fish cannot take the food of slower, sicker ones. */
const FULL_SECONDS = 60;

export function newBody(rand: () => number): Body {
  return {
    x: 4 + rand() * (COLS - 14),
    y: 2 + rand() * (ROWS - 12),
    vx: rand() < 0.5 ? -1 : 1,
    vy: rand() - 0.5,
    full: 0,
  };
}

export function sinkPellets(pellets: Pellet[], dt: number): Pellet[] {
  const floor = ROWS - SAND - 1;
  return pellets
    .map((p) => {
      const y = Math.min(floor, p.y + SINK * dt);
      return { x: Math.min(p.x, COLS - 1), y, rest: y === floor ? p.rest + dt : 0 };
    })
    .filter((p) => p.rest < 30);
}

/**
 * Moves one fish. `width` and `height` are its sprite size.
 * Returns the index of the pellet it ate, or -1.
 */
export function swim(
  body: Body,
  fish: Fish,
  width: number,
  height: number,
  pellets: Pellet[],
  now: number,
  dt: number,
  rand: () => number,
): number {
  const state = health(fish, now);
  body.full = Math.max(0, body.full - dt);
  if (state === "dead") {
    // The tank may have shrunk, for example when a phone is rotated.
    body.x = Math.max(0, Math.min(body.x, COLS - width));
    body.y = Math.max(0, Math.min(body.y - 1.5 * dt, ROWS - SAND - height));
    return -1;
  }

  const maxX = COLS - width;
  const maxY = ROWS - SAND - height;
  const midX = body.x + (width - 1) / 2;
  const midY = body.y + (height - 1) / 2;

  let target = -1;
  let best = Infinity;
  if (body.full === 0) {
    pellets.forEach((p, i) => {
      const d = Math.hypot(p.x - midX, p.y - midY);
      if (d < best) [best, target] = [d, i];
    });
  }

  const pellet = pellets[target];
  if (pellet) {
    // Any part of the fish can take food, so reach grows with its size.
    if (Math.abs(pellet.x - midX) <= width / 2 + 0.5 && Math.abs(pellet.y - midY) <= height / 2 + 0.5) {
      body.full = FULL_SECONDS;
      return target;
    }
    const dx = pellet.x - midX;
    const dy = pellet.y - midY;
    const len = Math.hypot(dx, dy) || 1;
    body.vx = dx / len || body.vx;
    body.vy = dy / len;
  } else if (rand() < dt * 0.4) {
    body.vy = rand() - 0.5;
    if (rand() < 0.2) body.vx = -body.vx;
  }

  const speed = SPEED[state] * (pellet ? 1.5 : 1);
  body.x += body.vx * speed * dt;
  body.y += body.vy * speed * 0.6 * dt;

  if (body.x <= 0) [body.x, body.vx] = [0, Math.abs(body.vx) || 1];
  if (body.x >= maxX) [body.x, body.vx] = [maxX, -(Math.abs(body.vx) || 1)];
  if (body.y <= 0) [body.y, body.vy] = [0, Math.abs(body.vy)];
  if (body.y >= maxY) [body.y, body.vy] = [maxY, -Math.abs(body.vy)];
  return -1;
}
