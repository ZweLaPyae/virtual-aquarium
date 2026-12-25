/** What the sky is doing, as far as the tank cares. */
export type Sky = "clear" | "cloudy" | "rain" | "storm";

export interface Weather {
  sky: Sky;
  /** "live" is recent, "saved" is an older reading, "default" means there is none to show. */
  source: "live" | "saved" | "default";
  at: number | null;
}

/** Turns a WMO weather code and the cloud cover (%) into one of the four skies. */
export function skyFor(code: number, cloud: number): Sky {
  if (code >= 95) return "storm";
  if (code >= 51) return "rain"; // drizzle, rain, showers and the rare snow codes
  if (code === 3 || code === 45 || code === 48 || cloud >= 70) return "cloudy";
  return "clear";
}
