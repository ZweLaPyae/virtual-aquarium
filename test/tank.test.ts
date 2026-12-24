import { afterEach, describe, expect, it } from "vitest";
import { tankColor } from "../src/render/canvas";
import { tankScene, tankWater } from "../src/render/tank";
import { drawFish, water } from "../src/render/compose";
import { DELUXE, caustics, drawRipples, reef } from "../src/render/deluxe";
import { SPRITES } from "../src/render/sprites";
import { DAY, type Fish } from "../src/sim/fish";
import { BASE, COLS, type Pellet, ROWS, SAND, newBody, setTankSize, sinkPellets, swim, tankFor } from "../src/sim/motion";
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
    for (const frames of Object.values(SPRITES).flatMap((stages) => Object.values(stages))) {
      for (const frame of frames) {
        expect(new Set(frame.map((line) => line.length)).size).toBe(1);
        expect(frame.join("")).toMatch(/^[0-9.]+$/);
      }
    }
  });

  it("gives every species its own adult shape", () => {
    const shapes = Object.values(SPRITES).map((s) => s.adult[0].join("\n").replace(/[0-9]/g, "#"));
    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it("grows each species with age and moves its tail", () => {
    for (const { baby, young, adult } of Object.values(SPRITES)) {
      expect(young[0].length).toBeGreaterThan(baby[0].length);
      expect(adult[0].length).toBeGreaterThan(young[0].length);
      expect(adult[0]).not.toEqual(adult[1]);
    }
  });

  it("gives premium fish several colours in the right shape", () => {
    for (const [species, stages] of Object.entries(DELUXE)) {
      const art = stages.adult[0];
      const mask = art.map((row) => row.map((c) => (c ? "#" : ".")).join(""));
      const plain = SPRITES[species as keyof typeof SPRITES].adult[0].map((row) => row.replace(/[0-9]/g, "#"));
      expect(mask).toEqual(plain);
      expect(new Set(art.flat().filter(Boolean).map((c) => c!.hue)).size).toBeGreaterThan(2);
    }
  });

  it("builds the same reef for the same seed", () => {
    const a = water(0, 0);
    const b = water(0, 0);
    reef(a, 42, 0);
    reef(b, 42, 0);
    expect(a).toEqual(b);
    expect(a).not.toEqual(water(0, 0));
  });

  const home = (seconds: number) => {
    const grid = tankWater(seconds);
    tankScene(grid, 42, seconds);
    return grid;
  };

  it("builds the same home tank for the same seed", () => {
    expect(home(0)).toEqual(home(0));
    expect(home(0)).not.toEqual(tankWater(0));
  });

  it("leaves open water above the plants on a phone-sized tank", () => {
    setTankSize(tankFor(375, 812));
    const grid = home(0);
    for (let y = 24; y < ROWS * 0.4; y++) { // below the filter current
      for (let x = 10; x < COLS / 2; x++) expect(grid[y]![x]!.water).toBe(true);
    }
    setTankSize(BASE);
  });

  it("keeps the equipment and plants moving", () => {
    expect(home(0)).not.toEqual(home(0.7));
  });

  it("draws the two versions differently", () => {
    const draw = (version: 1 | 2) => {
      const grid = water(0, 0);
      drawFish(grid, fish, newBody(seeded(1)), 0, version);
      return grid;
    };
    expect(draw(1)).not.toEqual(draw(2));
  });

  it("draws a sick fish paler than a healthy one", () => {
    // Same age in both, so only the condition differs.
    const total = (lastFedAt: number) => {
      const grid = water(0, 0);
      drawFish(grid, { ...fish, lastFedAt }, { ...newBody(seeded(1)), x: 5, y: 5, vx: 1 }, 4 * DAY);
      return grid.flat().filter((c) => !c.water).reduce((sum, c) => sum + c.d, 0);
    };
    expect(total(0)).toBeLessThan(total(4 * DAY));
  });
});

describe("screen-sized tank", () => {
  afterEach(() => setTankSize(BASE));

  it("fits more digits on a bigger screen", () => {
    expect(tankFor(1920, 1080).cols).toBeGreaterThan(tankFor(375, 812).cols);
    expect(tankFor(375, 812)).toEqual({ cols: 68, rows: 114 });
  });

  it("never gets too small for the largest fish", () => {
    expect(tankFor(100, 100)).toEqual({ cols: 40, rows: 36 });
  });

  it("draws a grid of the chosen size", () => {
    setTankSize({ cols: 30, rows: 50 });
    const grid = water(0, 0);
    expect(grid).toHaveLength(50);
    expect(grid[0]).toHaveLength(30);
  });

  it.each([0, 8 * DAY])("pulls a fish back inside when the tank shrinks (at %i ms)", (now) => {
    const body = { ...newBody(seeded(1)), x: 55, y: 20, vx: 1 };
    setTankSize({ cols: 30, rows: 50 });
    swim(body, fish, 12, 7, [], now, 0.1, seeded(5));
    expect(body.x).toBeLessThanOrEqual(18);
  });
});

describe("home tank colours", () => {
  it.each([0, 1])("keeps higher digits darker (darkness %i)", (dark) => {
    for (const isWater of [true, false]) {
      const light = (d: number) => tankColor({ d, hue: 30, sat: 60, water: isWater }, dark).l;
      for (let d = 1; d <= 9; d++) expect(light(d)).toBeLessThan(light(d - 1));
    }
  });

  it("keeps the darkest digit visible on the black backing", () => {
    expect(tankColor({ d: 9, hue: 30, sat: 60 }, 1).l).toBeGreaterThanOrEqual(30);
  });

  it("dims colours at night without changing them, and turns the water blue", () => {
    const orange = { d: 3, hue: 30, sat: 60 };
    expect(tankColor(orange, 1).h).toBe(30);
    expect(tankColor(orange, 1).s).toBeLessThan(tankColor(orange, 0).s);
    expect(tankColor({ d: 3, hue: 176, sat: 45, water: true }, 1).h).toBeCloseTo(222);
  });
});

describe("swimming moods", () => {
  it("rests, cruises and darts over a couple of minutes", () => {
    const rand = seeded(9);
    const body = newBody(rand);
    let slowest = Infinity;
    let fastest = 0;
    for (let i = 0; i < 2400; i++) {
      swim(body, fish, 8, 5, [], 0, 0.05, rand);
      slowest = Math.min(slowest, body.pace);
      fastest = Math.max(fastest, body.pace);
    }
    expect(slowest).toBeLessThan(0.3);
    expect(fastest).toBeGreaterThan(2);
  });
});

describe("motion and light", () => {
  const cells = (facing: number, beat: number) => {
    const grid = water(0, 0);
    drawFish(grid, fish, { ...newBody(seeded(1)), x: 20, y: 20, vx: 1, facing, beat }, 0, 1);
    const at: [number, number][] = [];
    grid.forEach((row, y) => row.forEach((c, x) => !c.water && at.push([x, y])));
    return at;
  };
  const widthOf = (at: [number, number][]) => Math.max(...at.map((p) => p[0])) - Math.min(...at.map((p) => p[0]));

  it("squeezes a fish while it turns", () => {
    expect(widthOf(cells(0, 0))).toBeLessThan(widthOf(cells(1, 0)) / 2);
  });

  it("bends the body as the tail beats", () => {
    expect(cells(1, 0.3)).not.toEqual(cells(1, 0.9));
  });

  it("turns a fish round over a few frames", () => {
    const body = { ...newBody(seeded(1)), vx: -1, facing: 1, mood: "rest" as const, timer: 99 };
    swim(body, fish, 8, 5, [], 0, 0.05, seeded(1));
    expect(body.facing).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) swim(body, fish, 8, 5, [], 0, 0.05, seeded(1));
    expect(body.facing).toBeLessThan(-0.9);
  });

  it("casts moving light on the sand and nowhere else", () => {
    const plain = water(0, 0);
    reef(plain, 42, 0);
    const lit = plain.map((row) => row.slice());
    caustics(lit, 1);
    const changed = plain.flatMap((row, y) => row.filter((c, x) => c !== lit[y]![x]));
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.every((c) => c.hue === 40)).toBe(true);
  });

  it("spreads a ripple outwards", () => {
    const reach = (age: number) => {
      const grid = water(0, 0);
      drawRipples(grid, [{ x: 40, y: 20, age }]);
      return Math.max(...grid[20]!.map((c, x) => (c.water ? 0 : x)));
    };
    expect(reach(0.5)).toBeGreaterThan(reach(0.1));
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
    const pellets: Pellet[] = [{ x: 30, y: ROWS - SAND - 1, rest: 0 }];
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
