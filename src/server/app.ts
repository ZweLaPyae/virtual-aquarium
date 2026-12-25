/** Routes requests. The server's clock is the only one that counts. */
import { appOrigin, cleanName, configured, currentUser, handleAuth, rename, signOut } from "./auth";
import type { Env } from "./db";
import { logError } from "./log";
import { feedFish, insertFish, isSpecies, listFish, listTanks, removeDeadFish } from "./tanks";
import { getWeather } from "./weather";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const fail = (status: number, error: string) => json({ error }, status);

/** The handler plus a safety net: anything unexpected is logged and answered politely. */
export async function serve(request: Request, env: Env, now = Date.now()): Promise<Response> {
  try {
    return await handle(request, env, now);
  } catch (error) {
    // The id is left out, so the log does not say whose tank it was.
    const route = new URL(request.url).pathname.replace(/^(\/api\/tanks|\/api\/tank\/fish)\/.+$/, "$1/:id");
    const reason = error instanceof Error ? error.message : String(error);
    await logError(env.DB, "server", `${request.method} ${route}: ${reason}`, now);
    return fail(500, "Something went wrong");
  }
}

/** For the scheduled check and for anyone asking whether the site works. No error details. */
async function health(env: Env, now: number): Promise<Response> {
  try {
    const weather = await getWeather(env.DB, now, env.WEATHER_URL);
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM errors WHERE at > ?").bind(now - 3_600_000).first<{ n: number }>();
    const status = weather.source === "live" ? "ok" : "degraded";
    return json({ status, database: "ok", weather: weather.source, errorsLastHour: recent?.n ?? 0 });
  } catch (error) {
    await logError(env.DB, "health", error, now);
    return json({ status: "down", database: "fail" }, 503);
  }
}

export async function handle(request: Request, env: Env, now = Date.now()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname.startsWith("/auth/") && pathname !== "/auth/logout") return handleAuth(request, env, now);
  if (!pathname.startsWith("/api/") && pathname !== "/auth/logout") return env.ASSETS.fetch(request);

  const method = request.method;
  // Changes are accepted only from our own pages.
  if (method !== "GET" && request.headers.get("origin") !== appOrigin(request, env)) return fail(403, "Wrong origin");
  if (pathname === "/auth/logout" && method === "POST") return signOut(request, env.DB, appOrigin(request, env));

  // Both are open to everyone and come before the sign-in lookup.
  if (pathname === "/api/health" && method === "GET") return health(env, now);
  if (pathname === "/api/weather" && method === "GET") return json(await getWeather(env.DB, now, env.WEATHER_URL));

  const user = await currentUser(request, env.DB, now);
  if (pathname === "/api/me" && method === "GET") return json({ user, providers: configured(env), now });
  if (pathname === "/api/tanks" && method === "GET") return json({ tanks: await listTanks(env.DB) });

  const visit = pathname.match(/^\/api\/tanks\/([\w-]+)$/);
  if (visit && method === "GET") {
    const owner = await env.DB.prepare("SELECT id, name FROM users WHERE id = ?").bind(visit[1]).first<{ id: string; name: string }>();
    return owner ? json({ owner, fish: await listFish(env.DB, owner.id), now }) : fail(404, "No such tank");
  }

  if (pathname === "/api/me/name" && method === "POST") {
    if (!user) return fail(401, "Sign in first");
    const sent = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const name = cleanName(sent?.name);
    if (!name) return fail(400, "Enter a name");
    await rename(env.DB, user.id, name);
    return json({ name });
  }

  if (!pathname.startsWith("/api/tank/") && pathname !== "/api/tank") return fail(404, "Not found");
  if (!user) return fail(401, "Sign in first");
  const tank = async () => json({ owner: user, fish: await listFish(env.DB, user.id), now });
  const body = method === "POST" ? (((await request.json().catch(() => null)) as Record<string, unknown> | null) ?? {}) : {};

  if (pathname === "/api/tank" && method === "GET") return tank();
  if (pathname === "/api/tank/feed" && method === "POST") {
    if (body.fishId !== undefined && !Number.isInteger(body.fishId)) return fail(400, "Bad fish id");
    await feedFish(env.DB, user.id, now, body.fishId as number | undefined);
    return tank();
  }
  if (pathname === "/api/tank/fish" && method === "POST") {
    if (!isSpecies(body.species)) return fail(400, "Unknown species");
    const added = await insertFish(env.DB, user.id, body.species, typeof body.name === "string" ? body.name : "", now);
    return added ? tank() : fail(409, "The tank is full");
  }
  const remove = pathname.match(/^\/api\/tank\/fish\/(\d+)$/);
  if (remove && method === "DELETE") {
    return (await removeDeadFish(env.DB, user.id, Number(remove[1]), now)) ? tank() : fail(409, "Only dead fish can be removed");
  }
  return fail(404, "Not found");
}
