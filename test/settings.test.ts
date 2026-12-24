import { describe, expect, it } from "vitest";
import { premium } from "../src/render/canvas";
import { darkFor, readTheme, readVersion } from "../src/sim/settings";

describe("theme choice", () => {
  it("holds day or night whatever the time", () => {
    for (const hour of [0, 6, 12, 18]) {
      expect(darkFor("day", hour)).toBe(0);
      expect(darkFor("night", hour)).toBe(1);
    }
  });

  it("follows the clock on system", () => {
    expect(darkFor("system", 12)).toBe(0);
    expect(darkFor("system", 23)).toBe(1);
  });

  it("falls back to defaults for missing or unknown saved values", () => {
    expect(readTheme(null)).toBe("system");
    expect(readTheme("purple")).toBe("system");
    expect(readVersion(null)).toBe(1);
    expect(readVersion("2")).toBe(2);
  });
});

describe("version 1 colours", () => {
  it.each([0, 1])("keeps higher digits darker (darkness %i)", (dark) => {
    for (const water of [true, false]) {
      const light = (d: number) => premium({ d, hue: 200, sat: 60, water }, dark).l;
      for (let d = 1; d <= 9; d++) expect(light(d)).toBeLessThan(light(d - 1));
    }
  });

  it("keeps water faint so the fish stand out", () => {
    expect(premium({ d: 3, hue: 192, sat: 32, water: true }, 1).a).toBeLessThan(0.4);
    expect(premium({ d: 3, hue: 28, sat: 75 }, 1).a).toBe(1);
  });
});
