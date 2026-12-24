import { beforeEach, describe, expect, it, vi } from "vitest";
import { handle } from "../src/server/app";
import type { Env } from "../src/server/db";
import { DAY, DEAD_AFTER, type Fish } from "../src/sim/fish";
import { memoryDb } from "./helpers/db";

const ORIGIN = "http://localhost:5173";
const START = 1_000_000_000_000;
let env: Env;

beforeEach(() => {
  env = { DB: memoryDb(), ASSETS: { fetch: async () => new Response("page") }, APP_ORIGIN: ORIGIN, DEV_LOGIN: "1" };
});

interface Options {
  method?: string;
  cookie?: string;
  body?: unknown;
  origin?: string | null;
  now?: number;
}
function call(path: string, { method = "GET", cookie, body, origin = ORIGIN, now = START }: Options = {}) {
  const headers: Record<string, string> = {};
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  return handle(new Request(ORIGIN + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
}

async function signIn(name: string): Promise<string> {
  const response = await call(`/auth/dev?name=${name}`);
  return response.headers.get("set-cookie")!.split(";")[0]!;
}
const read = async (response: Response) => (await response.json()) as { fish: Fish[]; owner: { id: string; name: string } };
const myTank = async (cookie: string, now = START) => read(await call("/api/tank", { cookie, now }));

describe("saving", () => {
  it("gives a new user one tank of three fish, kept between sign-ins", async () => {
    const first = await signIn("alice");
    await call("/api/tank/fish", { method: "POST", cookie: first, body: { species: "guppy", name: "Dot" } });
    const again = await signIn("alice");
    expect((await myTank(again)).fish.map((f) => f.name)).toEqual(["Mango", "Blue", "Pip", "Dot"]);
  });

  it("stops at eight fish", async () => {
    const cookie = await signIn("alice");
    const add = () => call("/api/tank/fish", { method: "POST", cookie, body: { species: "neon" } });
    for (let i = 0; i < 5; i++) expect((await add()).status).toBe(200);
    expect((await add()).status).toBe(409);
    expect((await myTank(cookie)).fish).toHaveLength(8);
  });
});

describe("permissions", () => {
  it.each([
    ["GET", "/api/tank"],
    ["POST", "/api/tank/feed"],
    ["POST", "/api/tank/fish"],
    ["DELETE", "/api/tank/fish/1"],
  ])("refuses %s %s without signing in", async (method, path) => {
    expect((await call(path, { method })).status).toBe(401);
  });

  it("lets anyone watch a tank", async () => {
    const id = (await myTank(await signIn("alice"))).owner.id;
    const seen = await read(await call(`/api/tanks/${id}`));
    expect(seen.owner.name).toBe("alice");
    expect(seen.fish).toHaveLength(3);
  });

  it("changes only the tank of whoever is signed in", async () => {
    const alice = await signIn("alice");
    const bob = await signIn("bob");
    const aliceId = (await myTank(alice)).owner.id;
    const later = START + 2 * DAY;
    await call("/api/tank/feed", { method: "POST", cookie: bob, body: { userId: aliceId }, now: later });
    expect((await myTank(alice, later)).fish[0]!.lastFedAt).toBe(START);
    expect((await myTank(bob, later)).fish[0]!.lastFedAt).toBe(later);
  });

  it("has no route that changes a tank by its id", async () => {
    const bob = await signIn("bob");
    const aliceId = (await myTank(await signIn("alice"))).owner.id;
    expect((await call(`/api/tanks/${aliceId}`, { method: "DELETE", cookie: bob })).status).toBe(404);
    expect((await call(`/api/tanks/${aliceId}`, { method: "POST", cookie: bob, body: {} })).status).toBe(404);
  });

  it.each([null, "https://evil.example"])("refuses changes sent from another site (origin %s)", async (origin) => {
    const cookie = await signIn("alice");
    expect((await call("/api/tank/feed", { method: "POST", cookie, origin, body: {} })).status).toBe(403);
  });

  it("ends the session on sign-out and after thirty days", async () => {
    const cookie = await signIn("alice");
    expect((await call("/api/tank", { cookie, now: START + 31 * DAY })).status).toBe(401);
    await call("/auth/logout", { method: "POST", cookie });
    expect((await call("/api/tank", { cookie })).status).toBe(401);
  });
});

describe("server-checked rules", () => {
  it("uses the server's clock, whatever the request says", async () => {
    const cookie = await signIn("alice");
    const later = START + DAY;
    await call("/api/tank/feed", { method: "POST", cookie, body: { now: START + 100 * DAY }, now: later });
    expect((await myTank(cookie, later)).fish[0]!.lastFedAt).toBe(later);
  });

  it("cannot feed the dead back to life, and removes only dead fish", async () => {
    const cookie = await signIn("alice");
    expect((await call("/api/tank/fish/1", { method: "DELETE", cookie })).status).toBe(409);
    const dead = START + DEAD_AFTER;
    await call("/api/tank/feed", { method: "POST", cookie, body: {}, now: dead });
    expect((await myTank(cookie, dead)).fish[0]!.lastFedAt).toBe(START);
    expect((await call("/api/tank/fish/1", { method: "DELETE", cookie, now: dead })).status).toBe(200);
  });

  it.each([{ species: "shark" }, { species: "toString" }, {}])("rejects the fish %j", async (body) => {
    const cookie = await signIn("alice");
    expect((await call("/api/tank/fish", { method: "POST", cookie, body })).status).toBe(400);
  });
});

describe("sign-in", () => {
  it("has no shortcut sign-in unless it is switched on and local", async () => {
    env.DEV_LOGIN = undefined;
    expect((await call("/auth/dev?name=x")).status).toBe(404);
    env.DEV_LOGIN = "1";
    env.APP_ORIGIN = "https://virtual-aquarium.example";
    expect((await call("/auth/dev?name=x")).status).toBe(404);
  });

  it("offers only providers that have keys", async () => {
    expect((await call("/auth/github")).status).toBe(404);
  });

  it("signs in through GitHub only when the state matches", async () => {
    env.GITHUB_CLIENT_ID = "test-id";
    env.GITHUB_CLIENT_SECRET = "test-secret";
    const start = await call("/auth/github");
    const state = new URL(start.headers.get("location")!).searchParams.get("state")!;
    const stateCookie = start.headers.get("set-cookie")!.split(";")[0]!;

    expect((await call(`/auth/github/callback?code=c&state=${state}`)).status).toBe(400);

    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(url.includes("access_token") ? { access_token: "t" } : { id: 7, login: "octo" }),
    );
    const done = await call(`/auth/github/callback?code=c&state=${state}`, { cookie: stateCookie });
    vi.unstubAllGlobals();
    expect(done.status).toBe(302);
    const session = done.headers.get("set-cookie")!.split(";")[0]!;
    expect((await myTank(session)).owner.name).toBe("octo");
  });
});
