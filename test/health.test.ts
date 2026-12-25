import { beforeEach, describe, expect, it, vi } from "vitest";
import { serve } from "../src/server/app";
import type { Db, Env } from "../src/server/db";
import { memoryDb } from "./helpers/db";

const START = 1_000_000_000_000;
const good = { current: { weather_code: 61, cloud_cover: 90 } };
let env: Env;

beforeEach(() => {
  env = { DB: memoryDb(), ASSETS: { fetch: async () => new Response("page") } };
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(good)));
});
const get = (path: string) => serve(new Request(`http://localhost${path}`), env, START);

describe("health check", () => {
  it("says ok when the database and weather work, without signing in", async () => {
    const response = await get("/api/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", database: "ok", weather: "live", errorsLastHour: 0 });
  });

  it("says degraded, but still up, when the weather service is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    const response = await get("/api/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "degraded", weather: "default", errorsLastHour: 1 });
  });

  it("says down when the database fails, without giving details", async () => {
    env.DB = { prepare: () => { throw new Error("secret detail"); } };
    const response = await get("/api/health");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "down", database: "fail" });
  });
});

describe("unexpected errors", () => {
  it("answers politely and records the route without the tank's id", async () => {
    const real = env.DB;
    env.DB = { prepare: (sql) => { if (sql.includes("FROM users")) throw new Error("boom"); return real.prepare(sql); } } satisfies Db;
    const response = await get("/api/tanks/abc-123");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Something went wrong" });
    const row = await real.prepare("SELECT source, message FROM errors").first();
    expect(row).toEqual({ source: "server", message: "GET /api/tanks/:id: boom" });
  });
});
