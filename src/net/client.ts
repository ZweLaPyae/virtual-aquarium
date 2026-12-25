/** Talks to the server. Every call returns null when it fails, so the page keeps working. */
import type { Fish, Species } from "../sim/fish";
import type { Weather } from "../sim/sky";

export interface Me {
  user: { id: string; name: string } | null;
  providers: ("github" | "google")[];
  now: number;
}
export interface Tank {
  owner: { id: string; name: string };
  fish: Fish[];
  now: number;
}

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T | null> {
  try {
    const response = await fetch(path, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return response.ok && response.status !== 204 ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

export const getMe = () => call<Me>("/api/me");
export const getWeather = () => call<Weather>("/api/weather");
export const getMyTank = () => call<Tank>("/api/tank");
export const getTank = (id: string) => call<Tank>(`/api/tanks/${encodeURIComponent(id)}`);
export const getTanks = () => call<{ tanks: { id: string; owner: string; fish: number }[] }>("/api/tanks");
export const postFeed = (fishId?: number) => call<Tank>("/api/tank/feed", "POST", { fishId });
export const postFish = (species: Species, name: string) => call<Tank>("/api/tank/fish", "POST", { species, name });
export const deleteFish = (id: number) => call<Tank>(`/api/tank/fish/${id}`, "DELETE");
export const postName = (name: string) => call<{ name: string }>("/api/me/name", "POST", { name });
export const logout = () => call("/auth/logout", "POST");
