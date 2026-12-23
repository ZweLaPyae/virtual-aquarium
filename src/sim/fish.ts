export const DAY = 86_400_000;
export const MAX_FISH = 8;

/** Time since last feeding at which each condition starts. */
export const HUNGRY_AFTER = 1 * DAY;
export const SICK_AFTER = 3 * DAY;
export const DEAD_AFTER = 7 * DAY;

/** Age at which a fish grows into the next size. */
export const YOUNG_AT = 2 * DAY;
export const ADULT_AT = 7 * DAY;

export const SPECIES = {
  goldfish: { label: "Goldfish", hue: 28 },
  neon: { label: "Neon tetra", hue: 218 },
  betta: { label: "Betta", hue: 340 },
  angel: { label: "Angelfish", hue: 265 },
  guppy: { label: "Guppy", hue: 165 },
} as const;

export type Species = keyof typeof SPECIES;
export type Health = "healthy" | "hungry" | "sick" | "dead";
export type Stage = "baby" | "young" | "adult";

export interface Fish {
  id: number;
  name: string;
  species: Species;
  bornAt: number;
  lastFedAt: number;
}

export function health(fish: Fish, now: number): Health {
  const unfed = now - fish.lastFedAt;
  if (unfed >= DEAD_AFTER) return "dead";
  if (unfed >= SICK_AFTER) return "sick";
  if (unfed >= HUNGRY_AFTER) return "hungry";
  return "healthy";
}

/** A dead fish stops ageing at the moment it died. */
export function age(fish: Fish, now: number): number {
  return Math.max(0, Math.min(now, fish.lastFedAt + DEAD_AFTER) - fish.bornAt);
}

export function stage(fish: Fish, now: number): Stage {
  const a = age(fish, now);
  if (a >= ADULT_AT) return "adult";
  if (a >= YOUNG_AT) return "young";
  return "baby";
}

/** Feeding cannot bring a dead fish back. */
export function feed(fish: Fish, now: number): Fish {
  return health(fish, now) === "dead" ? fish : { ...fish, lastFedAt: now };
}

/** Returns null when the tank is full. Dead fish still take a place until removed. */
export function addFish(fish: Fish[], species: Species, name: string, now: number): Fish[] | null {
  if (fish.length >= MAX_FISH) return null;
  const id = fish.reduce((max, f) => Math.max(max, f.id), 0) + 1;
  const trimmed = name.trim().slice(0, 16) || `${SPECIES[species].label} ${id}`;
  return [...fish, { id, name: trimmed, species, bornAt: now, lastFedAt: now }];
}

/** Only dead fish can be removed. */
export function removeDead(fish: Fish[], id: number, now: number): Fish[] {
  return fish.filter((f) => f.id !== id || health(f, now) !== "dead");
}
