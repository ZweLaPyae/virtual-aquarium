import { type Fish, type Health, type Species, health } from "./fish";

/** The size decorations are scaled from. */
export const BASE = { cols: 128, rows: 64 } as const;
/** Room for the largest fish to turn around. */
const MIN = { cols: 40, rows: 36 } as const;

export let COLS: number = BASE.cols;
export let ROWS: number = BASE.rows;

/**
 * Fills a screen of this many pixels with digit cells. Small screens get smaller
 * digits and fewer of them, so fish keep a sensible size.
 */
export function tankFor(width: number, height: number): { cols: number; rows: number } {
  const cellW = width < 600 ? 5.5 : 7;
  return {
    cols: Math.max(MIN.cols, Math.round(width / cellW)),
    rows: Math.max(MIN.rows, Math.round(height / (cellW * 1.3))),
  };
}

export function setTankSize(size: { cols: number; rows: number }): void {
  COLS = size.cols;
  ROWS = size.rows;
}
/** Rows of sand at the bottom. */
export const SAND = 4;

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds before this fish wants another pellet. */
  full: number;
  mood: Mood;
  /** Seconds left in this mood. */
  timer: number;
  /** Current speed as a share of cruising speed; eases towards the mood's pace. */
  pace: number;
  /** Counts tail beats. */
  beat: number;
  /** -1 facing left to 1 facing right; passes through 0 while turning. */
  facing: number;
}

export type Mood = "rest" | "cruise" | "dart";

const PACE: Record<Mood, number> = { rest: 0.08, cruise: 1, dart: 3 };
const SECONDS: Record<Mood, [number, number]> = { rest: [1.5, 5], cruise: [2.5, 7], dart: [0.4, 1.2] };

/** How often each species chooses to rest or dart; the rest of the time it cruises. */
const TEMPER: Record<Species, { rest: number; dart: number }> = {
  goldfish: { rest: 0.3, dart: 0.1 },
  neon: { rest: 0.15, dart: 0.4 },
  betta: { rest: 0.5, dart: 0.1 },
  angel: { rest: 0.45, dart: 0.05 },
  guppy: { rest: 0.2, dart: 0.3 },
};

function changeMood(body: Body, species: Species, sick: boolean, rand: () => number): void {
  const { rest, dart } = TEMPER[species];
  const roll = rand();
  const resting = sick ? 0.75 : rest;
  body.mood = roll < resting ? "rest" : !sick && roll < resting + dart ? "dart" : "cruise";
  const [min, max] = SECONDS[body.mood];
  body.timer = min + rand() * (max - min);
  // A new direction often comes with a new mood.
  if (body.mood !== "rest") {
    body.vx = (rand() < 0.3 ? -1 : 1) * Math.sign(body.vx || 1);
    body.vy = (rand() - 0.5) * (body.mood === "dart" ? 1.6 : 0.9);
  }
}

export interface Pellet {
  x: number;
  y: number;
  /** Seconds spent resting on the sand. */
  rest: number;
}

/** Cells per second. */
const SPEED: Record<Health, number> = { healthy: 8, hungry: 6, sick: 2.4, dead: 0 };
const SINK = 4;
/** Long enough that one fish cannot take the food of slower, sicker ones. */
const FULL_SECONDS = 60;

export function newBody(rand: () => number): Body {
  const vx = rand() < 0.5 ? -1 : 1;
  return {
    x: 8 + rand() * Math.max(0, COLS - 36),
    y: 4 + rand() * Math.max(0, ROWS - 30),
    vx,
    facing: vx,
    vy: rand() - 0.5,
    full: 0,
    mood: "cruise",
    timer: rand() * 4,
    pace: 1,
    beat: rand() * 2,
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
  body.facing += (Math.sign(body.vx || body.facing) - body.facing) * Math.min(1, dt * 7);
  if (state === "dead") {
    // The tank may have shrunk, for example when a phone is rotated.
    body.x = Math.max(0, Math.min(body.x, COLS - width));
    body.y = Math.max(0, Math.min(body.y - 3 * dt, ROWS - SAND - height));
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
  } else {
    body.timer -= dt;
    if (body.timer <= 0) changeMood(body, fish.species, state === "sick", rand);
    // Chasing food can leave a fish pointing nearly straight up or down.
    body.vx = Math.sign(body.vx || 1);
  }

  // Ease in and out, so a dart starts quickly and glides to a stop.
  const wanted = pellet ? 1.6 : PACE[body.mood];
  body.pace += (wanted - body.pace) * Math.min(1, dt * (wanted > body.pace ? 6 : 1.8));
  body.beat += dt * (1 + body.pace * 2.5);

  const speed = SPEED[state] * body.pace;
  body.x += body.vx * speed * dt;
  body.y += body.vy * speed * 0.6 * dt;

  if (body.x <= 0) [body.x, body.vx] = [0, Math.abs(body.vx) || 1];
  if (body.x >= maxX) [body.x, body.vx] = [maxX, -(Math.abs(body.vx) || 1)];
  if (body.y <= 0) [body.y, body.vy] = [0, Math.abs(body.vy)];
  if (body.y >= maxY) [body.y, body.vy] = [maxY, -Math.abs(body.vy)];
  return -1;
}
