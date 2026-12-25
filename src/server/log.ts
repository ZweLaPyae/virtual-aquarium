/** The error log: kept in the database, and sent to Cloudflare's logs. */
import type { Db } from "./db";

export const KEPT = 100;

/** Never throws: failing to record a problem must not cause another. */
export async function logError(db: Db, source: string, error: unknown, now: number): Promise<void> {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 300);
  console.error(`[${source}] ${message}`);
  try {
    await db.prepare("INSERT INTO errors (at, source, message) VALUES (?, ?, ?)").bind(now, source, message).run();
    await db.prepare("DELETE FROM errors WHERE id <= (SELECT MAX(id) FROM errors) - ?").bind(KEPT).run();
  } catch {
    // The database may be what broke. The console line above is then the only record.
  }
}
