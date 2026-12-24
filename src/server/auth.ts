/** Sign-in with GitHub or Google, and the sessions that follow. No passwords or email addresses are kept. */
import type { Db, Env } from "./db";
import { insertFish } from "./tanks";

export interface User {
  id: string;
  name: string;
}
export type Provider = "github" | "google";

const SESSION_DAYS = 30;

interface Profile {
  id: string;
  name: string;
}

const PROVIDERS = {
  github: {
    authorize: "https://github.com/login/oauth/authorize",
    token: "https://github.com/login/oauth/access_token",
    profile: "https://api.github.com/user",
    scope: "",
    read: (p: Record<string, unknown>): Profile => ({ id: String(p.id ?? ""), name: String(p.login ?? "") }),
  },
  google: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    profile: "https://openidconnect.googleapis.com/v1/userinfo",
    scope: "openid profile",
    // First name only: the name is shown to every visitor.
    read: (p: Record<string, unknown>): Profile => ({ id: String(p.sub ?? ""), name: String(p.given_name ?? p.name ?? "") }),
  },
};

const credentials = (env: Env, provider: Provider) =>
  provider === "github"
    ? { id: env.GITHUB_CLIENT_ID, secret: env.GITHUB_CLIENT_SECRET }
    : { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET };

export const configured = (env: Env): Provider[] =>
  (["github", "google"] as const).filter((p) => credentials(env, p).id && credentials(env, p).secret);

export const appOrigin = (request: Request, env: Env) => env.APP_ORIGIN || new URL(request.url).origin;

export const readCookie = (request: Request, name: string) =>
  request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim().split("="))
    .find(([key]) => key === name)?.[1];

const cookie = (name: string, value: string, seconds: number, origin: string) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${origin.startsWith("https:") ? "; Secure" : ""}`;

const random = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Only a hash is stored, so reading the database does not give anyone a session. */
async function hash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function currentUser(request: Request, db: Db, now: number): Promise<User | null> {
  const token = readCookie(request, "session");
  if (!token) return null;
  return db
    .prepare("SELECT users.id, users.name FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ?")
    .bind(await hash(token), now)
    .first<User>();
}

/** Finds or creates the user (with a first tank of three fish) and starts a session. */
async function signIn(db: Db, provider: string, profile: Profile, now: number, origin: string): Promise<Response> {
  const name = profile.name.trim().slice(0, 32) || "Fishkeeper";
  const id = crypto.randomUUID();
  const { meta } = await db
    .prepare("INSERT OR IGNORE INTO users (id, provider, provider_id, name, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, provider, profile.id, name, now)
    .run();
  const user = await db.prepare("SELECT id FROM users WHERE provider = ? AND provider_id = ?").bind(provider, profile.id).first<{ id: string }>();
  if (!user) throw new Error("The user was not saved");
  if (meta.changes > 0) {
    await insertFish(db, user.id, "goldfish", "Mango", now);
    await insertFish(db, user.id, "neon", "Blue", now);
    await insertFish(db, user.id, "betta", "Pip", now);
  }
  const token = random();
  await db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now).run();
  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await hash(token), user.id, now + SESSION_DAYS * 86_400_000)
    .run();
  return new Response(null, {
    status: 302,
    headers: { location: `${origin}/`, "set-cookie": cookie("session", token, SESSION_DAYS * 86_400, origin) },
  });
}

export const NAME_MAX = 32;

/** A chosen display name made safe to show to others, or "" if nothing is left of it. */
export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "";
  // Control characters and text-direction overrides could disguise a name.
  const plain = value.replace(/\s+/g, " ").replace(/[\p{Cc}\u200B\u202A-\u202E\u2066-\u2069]/gu, "");
  return [...plain.trim()].slice(0, NAME_MAX).join("").trim();
}

export async function rename(db: Db, userId: string, name: string): Promise<void> {
  await db.prepare("UPDATE users SET name = ? WHERE id = ?").bind(name, userId).run();
}

export async function signOut(request: Request, db: Db, origin: string): Promise<Response> {
  const token = readCookie(request, "session");
  if (token) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await hash(token)).run();
  return new Response(null, { status: 204, headers: { "set-cookie": cookie("session", "", 0, origin) } });
}

/** Handles /auth/{provider} and /auth/{provider}/callback. */
export async function handleAuth(request: Request, env: Env, now: number): Promise<Response> {
  const url = new URL(request.url);
  const origin = appOrigin(request, env);
  const [, , name, step] = url.pathname.split("/");

  if (name === "dev") {
    const local = ["localhost", "127.0.0.1"].includes(new URL(origin).hostname) && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (env.DEV_LOGIN !== "1" || !local) return new Response("Not found", { status: 404 });
    const who = url.searchParams.get("name")?.slice(0, 32) || "Local tester";
    return signIn(env.DB, "dev", { id: who, name: who }, now, origin);
  }

  if ((name !== "github" && name !== "google") || !configured(env).includes(name)) return new Response("Not found", { status: 404 });
  const provider = PROVIDERS[name];
  const client = credentials(env, name);
  const redirect = `${origin}/auth/${name}/callback`;

  if (!step) {
    const state = random();
    const target = new URL(provider.authorize);
    target.search = new URLSearchParams({
      client_id: client.id!,
      redirect_uri: redirect,
      response_type: "code",
      scope: provider.scope,
      state,
    }).toString();
    return new Response(null, { status: 302, headers: { location: target.toString(), "set-cookie": cookie("state", state, 600, origin) } });
  }

  // The state must match the cookie set above, or someone else started this sign-in.
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (step !== "callback" || !code || !state || state !== readCookie(request, "state")) {
    return new Response("Sign-in failed. Go back and try again.", { status: 400 });
  }
  const tokenResponse = await fetch(provider.token, {
    method: "POST",
    headers: { accept: "application/json" },
    body: new URLSearchParams({
      client_id: client.id!,
      client_secret: client.secret!,
      code,
      redirect_uri: redirect,
      grant_type: "authorization_code",
    }),
  });
  const { access_token } = (await tokenResponse.json().catch(() => ({}))) as { access_token?: string };
  if (!access_token) return new Response("Sign-in failed. Go back and try again.", { status: 502 });
  const profileResponse = await fetch(provider.profile, {
    headers: { authorization: `Bearer ${access_token}`, "user-agent": "virtual-aquarium", accept: "application/json" },
  });
  if (!profileResponse.ok) return new Response("Sign-in failed. Go back and try again.", { status: 502 });
  const profile = provider.read((await profileResponse.json()) as Record<string, unknown>);
  if (!profile.id) return new Response("Sign-in failed. Go back and try again.", { status: 502 });
  return signIn(env.DB, name, profile, now, origin);
}
