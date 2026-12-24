/** Reading and changing tanks. Every change takes the owner's id from their session. */
import { DEAD_AFTER, MAX_FISH, SPECIES, type Fish, type Species } from "../sim/fish";
import type { Db } from "./db";

interface Row {
  id: number;
  name: string;
  species: Species;
  born_at: number;
  last_fed_at: number;
}

export async function listFish(db: Db, userId: string): Promise<Fish[]> {
  const { results } = await db.prepare("SELECT id, name, species, born_at, last_fed_at FROM fish WHERE user_id = ? ORDER BY id").bind(userId).all<Row>();
  return results.map((r) => ({ id: r.id, name: r.name, species: r.species, bornAt: r.born_at, lastFedAt: r.last_fed_at }));
}

export const isSpecies = (value: unknown): value is Species => typeof value === "string" && Object.hasOwn(SPECIES, value);

/** False when the tank is full. One statement, so two requests at once cannot pass the limit. */
export async function insertFish(db: Db, userId: string, species: Species, name: string, now: number): Promise<boolean> {
  const trimmed = name.trim().slice(0, 16);
  const { meta } = await db
    .prepare(
      `INSERT INTO fish (user_id, id, name, species, born_at, last_fed_at)
       SELECT ?1, next, CASE WHEN ?2 = '' THEN ?3 || ' ' || next ELSE ?2 END, ?4, ?5, ?5
       FROM (SELECT COALESCE(MAX(id), 0) + 1 AS next, COUNT(*) AS total FROM fish WHERE user_id = ?1)
       WHERE total < ?6`,
    )
    .bind(userId, trimmed, SPECIES[species].label, species, now, MAX_FISH)
    .run();
  return meta.changes > 0;
}

/** Feeds one fish, or all of them. The dead stay dead. */
export async function feedFish(db: Db, userId: string, now: number, fishId?: number): Promise<void> {
  await db
    .prepare("UPDATE fish SET last_fed_at = ?1 WHERE user_id = ?2 AND ?1 - last_fed_at < ?3 AND (?4 IS NULL OR id = ?4)")
    .bind(now, userId, DEAD_AFTER, fishId ?? null)
    .run();
}

/** Only dead fish can be removed, judged by the server's clock. */
export async function removeDeadFish(db: Db, userId: string, fishId: number, now: number): Promise<boolean> {
  const { meta } = await db.prepare("DELETE FROM fish WHERE user_id = ? AND id = ? AND ? - last_fed_at >= ?").bind(userId, fishId, now, DEAD_AFTER).run();
  return meta.changes > 0;
}

export async function listTanks(db: Db): Promise<{ id: string; owner: string; fish: number }[]> {
  const { results } = await db
    .prepare(
      `SELECT users.id AS id, users.name AS owner, COUNT(fish.id) AS fish
       FROM users LEFT JOIN fish ON fish.user_id = users.id
       GROUP BY users.id ORDER BY users.created_at DESC LIMIT 50`,
    )
    .all<{ id: string; owner: string; fish: number }>();
  return results;
}
