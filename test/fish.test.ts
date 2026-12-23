import { describe, expect, it } from "vitest";
import { DAY, type Fish, MAX_FISH, addFish, age, feed, health, removeDead, stage } from "../src/sim/fish";

const fish: Fish = { id: 1, name: "Test", species: "guppy", bornAt: 0, lastFedAt: 0 };

describe("hunger", () => {
  it.each([
    [0, "healthy"],
    [DAY - 1, "healthy"],
    [DAY, "hungry"],
    [3 * DAY - 1, "hungry"],
    [3 * DAY, "sick"],
    [7 * DAY - 1, "sick"],
    [7 * DAY, "dead"],
  ])("after %i ms unfed is %s", (now, expected) => {
    expect(health(fish, now)).toBe(expected);
  });

  it("recovers a sick fish when fed", () => {
    expect(health(feed(fish, 4 * DAY), 4 * DAY)).toBe("healthy");
  });

  it("cannot revive a dead fish", () => {
    expect(health(feed(fish, 8 * DAY), 8 * DAY)).toBe("dead");
  });
});

describe("growth", () => {
  const fed = (now: number) => ({ ...fish, lastFedAt: now });

  it("grows from baby to young to adult", () => {
    expect(stage(fed(0), 0)).toBe("baby");
    expect(stage(fed(2 * DAY), 2 * DAY)).toBe("young");
    expect(stage(fed(7 * DAY), 7 * DAY)).toBe("adult");
  });

  it("stops ageing at death", () => {
    expect(age(fish, 30 * DAY)).toBe(7 * DAY);
  });
});

describe("tank", () => {
  const full = () => {
    let list: Fish[] = [];
    for (let i = 0; i < MAX_FISH; i++) list = addFish(list, "neon", "", 0)!;
    return list;
  };

  it("holds no more than 8 fish", () => {
    expect(full()).toHaveLength(8);
    expect(addFish(full(), "neon", "", 0)).toBeNull();
  });

  it("gives unnamed fish a default name and trims long ones", () => {
    expect(addFish([], "neon", "  ", 0)![0]!.name).toBe("Neon tetra 1");
    expect(addFish([], "neon", "a".repeat(40), 0)![0]!.name).toHaveLength(16);
  });

  it("removes only dead fish", () => {
    expect(removeDead([fish], 1, DAY)).toHaveLength(1);
    expect(removeDead([fish], 1, 8 * DAY)).toHaveLength(0);
  });
});
