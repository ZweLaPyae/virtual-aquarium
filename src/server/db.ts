/** The part of Cloudflare's D1 database that this app uses. */
export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Db {
  prepare(sql: string): Statement;
}

export interface Env {
  DB: Db;
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** The address people use, when it differs from the one the Worker sees (local development). */
  APP_ORIGIN?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** "1" allows signing in without a provider, on localhost only. Never set it on the live site. */
  DEV_LOGIN?: string;
  /** Replaces the weather service's address, to rehearse an outage locally. Leave unset on the live site. */
  WEATHER_URL?: string;
}
