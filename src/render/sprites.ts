import type { Species, Stage } from "../sim/fish";

type Frames = readonly [readonly string[], readonly string[]];

/** A shade for the point (u, v), or null if the fish is not there. u runs tail to nose, v top to bottom. */
type Shape = (u: number, v: number) => number | null;

const oval = (u: number, v: number, cx: number, cy: number, rx: number, ry: number) =>
  Math.hypot((u - cx) / rx, (v - cy) / ry);

/** A fin that widens from its root at (x0) to its edge at (x1), with rounded ends. */
function fan(u: number, v: number, x0: number, x1: number, root: number, edge: number): boolean {
  const t = (u - x0) / (x1 - x0);
  if (t < 0 || t > 1) return false;
  return Math.abs(v - 0.5) <= root + (edge - root) * Math.sin((t * Math.PI) / 2);
}

/** Lighter at the rim, darker towards the middle. */
const shade = (r: number) => Math.round(8 - 3.5 * r * r);
/** Thin stripes along a fin. */
const ray = (v: number) => (Math.floor(Math.abs(v - 0.5) * 14) % 2 ? 4 : 3);

export const SHAPES: Record<Species, Shape> = {
  goldfish(u, v) {
    const body = oval(u, v, 0.63, 0.5, 0.36, 0.4);
    if (body <= 1) return shade(body);
    if (fan(u, v, 0.34, 0, 0.1, 0.48) && !(u < 0.12 && Math.abs(v - 0.5) < 0.16)) return ray(v);
    return oval(u, v, 0.6, 0.12, 0.17, 0.12) <= 1 || oval(u, v, 0.56, 0.9, 0.11, 0.1) <= 1 ? 4 : null;
  },
  neon(u, v) {
    const body = oval(u, v, 0.6, 0.5, 0.4, 0.36);
    if (body <= 1) return Math.abs(v - 0.47) < 0.12 ? 9 : shade(body) - 1;
    if (fan(u, v, 0.24, 0, 0.08, 0.46) && !(u < 0.1 && Math.abs(v - 0.5) < 0.2)) return 4;
    return oval(u, v, 0.55, 0.14, 0.12, 0.14) <= 1 ? 4 : null;
  },
  betta(u, v) {
    const body = oval(u, v, 0.73, 0.5, 0.27, 0.22);
    if (body <= 1) return shade(body);
    if (oval(u, v, 0.55, 0.22, 0.24, 0.2) <= 1 || oval(u, v, 0.55, 0.78, 0.24, 0.2) <= 1) return ray(u);
    return fan(u, v, 0.55, 0, 0.1, 0.5) && oval(u, v, 0.55, 0.5, 0.55, 0.52) <= 1 ? ray(v) : null;
  },
  angel(u, v) {
    const dy = Math.abs(v - 0.5);
    const body = (u - 0.66) / 0.34;
    if (Math.abs(body) ** 1.3 + (dy / 0.29) ** 1.3 <= 1) {
      return Math.floor(u * 9) % 3 === 0 ? 9 : shade(Math.abs(body) * 0.8);
    }
    // Long top and bottom fins that sweep back to a point.
    const t = (dy - 0.12) / 0.38;
    if (t >= 0 && t <= 1 && u >= 0.34 - 0.2 * t && u <= 0.78 - 0.55 * t) return 4;
    return fan(u, v, 0.36, 0.08, 0.08, 0.24) ? ray(v) : null;
  },
  guppy(u, v) {
    const body = oval(u, v, 0.72, 0.5, 0.28, 0.25);
    if (body <= 1) return shade(body);
    if (fan(u, v, 0.48, 0, 0.07, 0.49) && oval(u, v, 0.48, 0.5, 0.48, 0.56) <= 1) {
      return oval(u, v, 0.18, 0.5, 0.07, 0.14) <= 1 ? 7 : ray(v);
    }
    return oval(u, v, 0.66, 0.22, 0.1, 0.12) <= 1 ? 4 : null;
  },
};

export const SIZES: Record<Species, Record<Stage, readonly [number, number]>> = {
  goldfish: { baby: [10, 7], young: [18, 11], adult: [26, 15] },
  neon: { baby: [12, 5], young: [18, 7], adult: [24, 9] },
  betta: { baby: [12, 7], young: [18, 11], adult: [26, 19] },
  angel: { baby: [10, 11], young: [14, 15], adult: [20, 23] },
  guppy: { baby: [10, 7], young: [16, 11], adult: [22, 15] },
};

/** Draws one frame. In the second frame the tail bends, more towards its tip. */
function raster(shape: Shape, width: number, height: number, bend: number): string[] {
  const eyeX = Math.round(width * 0.84) - 1;
  const eyeY = Math.round(height * 0.42) - 1;
  const eye = width >= 16 ? 2 : 1;
  return Array.from({ length: height }, (_, y) => {
    let line = "";
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const v = (y + 0.5) / height - (u < 0.4 ? (bend * (0.4 - u)) / 0.4 : 0);
      const d = shape(u, v);
      const isEye = x >= eyeX && x < eyeX + eye && y >= eyeY && y < eyeY + eye;
      line += d === null ? "." : isEye ? "9" : String(d);
    }
    return line;
  });
}

/** Facing right. Each digit is a shade, "." is see-through. Two frames move the tail. */
export const SPRITES = Object.fromEntries(
  Object.entries(SIZES).map(([species, stages]) => [
    species,
    Object.fromEntries(
      Object.entries(stages).map(([stage, [w, h]]) => {
        const shape = SHAPES[species as Species];
        return [stage, [raster(shape, w, h, 0), raster(shape, w, h, 0.09)]];
      }),
    ),
  ]),
) as unknown as Record<Species, Record<Stage, Frames>>;
