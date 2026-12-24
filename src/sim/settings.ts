import { darkness } from "./night";

export type ThemeMode = "day" | "night" | "system";
export type Version = 1 | 2;

/** "system" follows the device's clock, fading through dawn and dusk. */
export function darkFor(mode: ThemeMode, hour: number): number {
  if (mode === "day") return 0;
  if (mode === "night") return 1;
  return darkness(hour);
}

export const readTheme = (value: string | null): ThemeMode => (value === "day" || value === "night" ? value : "system");
export const readVersion = (value: string | null): Version => (value === "1" ? 1 : 2);
