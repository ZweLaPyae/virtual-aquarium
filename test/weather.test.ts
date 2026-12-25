/// <reference types="node" />
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../src/server/db";
import { KEPT, logError } from "../src/server/log";
import { FRESH, RETRY, STALE, getWeather, parseReading } from "../src/server/weather";
import { skyFor } from "../src/sim/sky";
import { memoryDb } from "./helpers/db";

/** A real reply from Open-Meteo, saved on 25 December 2026. */
const sample = JSON.parse(readFileSync("test/fixtures/open-meteo.json", "utf8"));
const reply = (code: number, cloud = 10) => ({ ...sample, current: { ...sample.current, weather_code: code, cloud_cover: cloud } });

const START = 1_000_000_000_000;
const answers = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const broken = () => vi.fn(async (): Promise<Response> => { throw new Error("Connection refused"); });
let db: Db;
beforeEach(() => {
  db = memoryDb();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
const read = (fetcher: ReturnType<typeof broken>, now = START) => getWeather(db, now, "https://weather.test", fetcher);
const logged = async () => (await db.prepare("SELECT source, message FROM errors ORDER BY id").all<{ source: string; message: string }>()).results;

describe("reading the reply", () => {
  it("understands the saved sample", () => expect(parseReading(sample)).toBe("clear"));

  it.each([[0, 10, "clear"], [2, 40, "clear"], [2, 90, "cloudy"], [3, 10, "cloudy"], [45, 0, "cloudy"], [51, 0, "rain"], [82, 0, "rain"], [95, 0, "storm"]] as const)(
    "shows code %i with %i%% cloud as %s",
    (code, cloud, sky) => expect(skyFor(code, cloud)).toBe(sky),
  );

  it.each([null, {}, { current: {} }, reply(200), reply(1.5), reply(0, 101), { current: { weather_code: "0", cloud_cover: 5 } }])(
    "rejects %j",
    (body) => expect(() => parseReading(body)).toThrow(),
  );
});

describe("when the service works", () => {
  it("asks once, then reuses the reading", async () => {
    const fetcher = answers(reply(61));
    expect(await read(fetcher)).toEqual({ sky: "rain", source: "live", at: START });
    expect(await read(fetcher, START + FRESH - 1)).toEqual({ sky: "rain", source: "live", at: START });
    expect(fetcher).toHaveBeenCalledTimes(1);
    await read(fetcher, START + FRESH);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe("when the service fails", () => {
  it.each([
    ["is unreachable", broken(), "Connection refused"],
    ["answers with an error", answers({}, 500), "Weather service answered 500"],
    ["answers nonsense", answers({ hello: 1 }), "Bad weather code"],
  ])("shows a clear sky and records it if it %s", async (_, fetcher, message) => {
    expect(await read(fetcher)).toEqual({ sky: "clear", source: "default", at: null });
    expect(await logged()).toEqual([{ source: "weather", message }]);
  });

  it("keeps the last reading for a while, then gives up on it", async () => {
    await read(answers(reply(95)));
    expect(await read(broken(), START + FRESH)).toEqual({ sky: "storm", source: "saved", at: START });
    expect((await read(broken(), START + STALE)).source).toBe("default");
  });

  it("waits before asking again, and recovers when the service returns", async () => {
    await read(broken());
    const back = answers(reply(3));
    await read(back, START + RETRY - 1);
    expect(back).not.toHaveBeenCalled();
    expect(await read(back, START + RETRY)).toMatchObject({ sky: "cloudy", source: "live" });
  });
});

describe("error log", () => {
  it("keeps only the newest entries, shortened", async () => {
    for (let i = 0; i < KEPT + 5; i++) await logError(db, "test", `number ${i} ${"x".repeat(400)}`, START + i);
    const rows = await logged();
    expect(rows).toHaveLength(KEPT);
    expect(rows[0]!.message).toMatch(/^number 5 /);
    expect(rows[0]!.message).toHaveLength(300);
  });

  it("does not throw when the database is what broke", async () => {
    const dead: Db = { prepare: () => { throw new Error("no database"); } };
    await expect(logError(dead, "test", "boom", START)).resolves.toBeUndefined();
  });
});
