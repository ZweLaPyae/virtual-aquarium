/**
 * The weather connector. It only reads, sends nothing about visitors, and the
 * tank carries on when the service is slow, down or answers nonsense.
 */
import { type Sky, type Weather, skyFor } from "../sim/sky";
import type { Db } from "./db";
import { logError } from "./log";

/** Bangkok. Weather data by Open-Meteo.com (CC BY 4.0), free for non-commercial use. */
export const WEATHER_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=13.75&longitude=100.5&current=weather_code,cloud_cover";

const MINUTE = 60_000;
/** A reading is used this long before asking again. */
export const FRESH = 15 * MINUTE;
/** After a failure, wait this long before asking again. */
export const RETRY = 5 * MINUTE;
/** An old reading is shown this long when new ones fail. */
export const STALE = 180 * MINUTE;
const TIMEOUT = 3000;

/** Rejects anything that is not the shape we expect. */
export function parseReading(body: unknown): Sky {
  const current = (body as { current?: Record<string, unknown> } | null)?.current;
  const code = current?.weather_code;
  const cloud = current?.cloud_cover;
  if (typeof code !== "number" || !Number.isInteger(code) || code < 0 || code > 99) throw new Error("Bad weather code");
  if (typeof cloud !== "number" || cloud < 0 || cloud > 100) throw new Error("Bad cloud cover");
  return skyFor(code, cloud);
}

interface Row {
  sky: Sky | null;
  fetched_at: number | null;
  tried_at: number;
}

export async function getWeather(db: Db, now: number, url = WEATHER_URL, fetcher: typeof fetch = fetch): Promise<Weather> {
  const row = await db.prepare("SELECT sky, fetched_at, tried_at FROM weather WHERE id = 1").first<Row>();
  const age = row?.fetched_at == null ? Infinity : now - row.fetched_at;
  const held = (source: "live" | "saved"): Weather => ({ sky: row!.sky!, source, at: row!.fetched_at });
  const fallback = (): Weather => (age < STALE ? held("saved") : { sky: "clear", source: "default", at: null });

  if (age < FRESH) return held("live");
  if (row && now - row.tried_at < RETRY) return fallback();

  try {
    const response = await fetcher(url, { signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok) throw new Error(`Weather service answered ${response.status}`);
    const sky = parseReading(await response.json());
    await db
      .prepare(
        "INSERT INTO weather (id, sky, fetched_at, tried_at) VALUES (1, ?, ?, ?) " +
          "ON CONFLICT (id) DO UPDATE SET sky = excluded.sky, fetched_at = excluded.fetched_at, tried_at = excluded.tried_at",
      )
      .bind(sky, now, now)
      .run();
    return { sky, source: "live", at: now };
  } catch (error) {
    await db
      .prepare("INSERT INTO weather (id, tried_at) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET tried_at = excluded.tried_at")
      .bind(now)
      .run();
    await logError(db, "weather", error, now);
    return fallback();
  }
}
