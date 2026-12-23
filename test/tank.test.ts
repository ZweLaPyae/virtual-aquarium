import { afterEach, describe, expect, it } from "vitest";
import { decorate, drawFish, water } from "../src/render/compose";
import { SPRITES } from "../src/render/sprites";
import { DAY, type Fish } from "../src/sim/fish";
import { COLS, NARROW, type Pellet, ROWS, WIDE, newBody, setTankSize, sinkPellets, swim } from "../src/sim/motion";
import { darkness } from "../src/sim/night";
import { seeded } from "../src/sim/random";

const fish: Fish = { id: 1, name: "Test", species: "guppy", bornAt: 0, lastFedAt: 0 };

describe("night", () => {
  it("is light by day, dark at night and in between at dusk", () => {
    expect(darkness(12)).toBe(0);
    expect(darkness(23)).toBe(1);
    expect(darkness(18)).toBe(0.5);
    expect(darkness(6)).toBe(0.5);
  });

  it("uses darker water digits at night", () => {
    const digits = (dark: number) => water(dark, 0).flat().map((c) => c.d);
    expect(Math.max(...digits(0))).toBeLessThanOrEqual(2);
    expect(Math.min(...digits(1))).toBeGreaterThanOrEqual(3);
  });
});

describe("drawing", () => {
  it("keeps every sprite frame rectangular", () => {
    for (const frames of Object.values(SPRITES)) {
      for (const frame of frames) {
        expect(new Set(frame.map((line) => line.length)).size).toBe(1);
        expect(frame.join("")).toMatch(/^[0-9.]+$/);
      }
    }
  });

  it("draws the same decorations for the same seed", () => {
    const a = water(0, 0);
    const b = water(0, 0);
    decorate(a, 42, 0);
    decorate(b, 42, 0);
    expect(a).toEqual(b);
  });

  it("draws a sick fish paler than a healthy one", () => {
    // Same age in both, so only the condition differs.
    const total = (lastFedAt: number) => {
      const grid = water(0, 0);
      drawFish(grid, { ...fish, lastFedAt }, { x: 5, y: 5, vx: 1, vy: 0, full: 0 }, 4 * DAY, 0);
      return grid.flat().filter((c) => c.hue === 165).reduce((sum, c) => sum + c.d, 0);
    };
    expect(total(0)).toBeLessThan(total(4 * DAY));
  });
});

describe("narrow tank", () => {
  afterEach(() => setTankSize(WIDE));

  it("draws a smaller grid", () => {
    setTankSize(NARROW);
    const grid = water(0, 0);
    expect(grid).toHaveLength(NARROW.rows);
    expect(grid[0]).toHaveLength(NARROW.cols);
  });

  it.each([0, 8 * DAY])("pulls a fish back inside when the tank shrinks (at %i ms)", (now) => {
    const body = { x: 55, y: 20, vx: 1, vy: 0, full: 0 };
    setTankSize(NARROW);
    swim(body, fish, 12, 7, [], now, 0.1, seeded(5));
    expect(body.x).toBeLessThanOrEqual(NARROW.cols - 12);
  });
});

describe("feeding", () => {
  it("lets a fish reach and eat a pellet", () => {
    const rand = seeded(1);
    const body = newBody(rand);
    let pellets: Pellet[] = [{ x: 40, y: 0, rest: 0 }];
    let eaten = -1;
    for (let i = 0; i < 1200 && eaten < 0; i++) {
      pellets = sinkPellets(pellets, 0.05);
      eaten = swim(body, fish, 5, 3, pellets, 0, 0.05, rand);
    }
    expect(eaten).toBe(0);
  });

  it.each([
    ["baby", 5, 3],
    ["young", 8, 5],
    ["adult", 12, 7],
  ])("lets a %s fish eat food resting on the sand", (_stage, width, height) => {
    const rand = seeded(4);
    const body = newBody(rand);
    const pellets: Pellet[] = [{ x: 30, y: ROWS - 3, rest: 0 }];
    let eaten = -1;
    for (let i = 0; i < 1200 && eaten < 0; i++) {
      eaten = swim(body, fish, width, height, pellets, 0, 0.05, rand);
    }
    expect(eaten).toBe(0);
  });

  it("leaves other food for the other fish after eating", () => {
    const rand = seeded(3);
    const body = newBody(rand);
    let pellets: Pellet[] = [{ x: 20, y: 10, rest: 0 }, { x: 40, y: 10, rest: 0 }];
    let meals = 0;
    for (let i = 0; i < 600; i++) {
      pellets = sinkPellets(pellets, 0.05);
      const eaten = swim(body, fish, 5, 3, pellets, 0, 0.05, rand);
      if (eaten >= 0) {
        pellets.splice(eaten, 1);
        meals++;
      }
    }
    expect(meals).toBe(1);
  });

  it("keeps a swimming fish inside the tank", () => {
    const rand = seeded(2);
    const body = newBody(rand);
    for (let i = 0; i < 5000; i++) {
      swim(body, fish, 12, 7, [], 0, 0.1, rand);
      expect(body.x).toBeGreaterThanOrEqual(0);
      expect(body.x).toBeLessThanOrEqual(COLS - 12);
      expect(body.y).toBeGreaterThanOrEqual(0);
      expect(body.y).toBeLessThanOrEqual(ROWS - 7);
    }
  });
});
