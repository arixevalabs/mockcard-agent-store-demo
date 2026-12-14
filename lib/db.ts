/**
 * The demo's database: Node's built-in SQLite, so there is nothing to install or run. One connection
 * per server process (kept on globalThis so dev-mode hot reloads reuse it).
 *
 * `orders` holds one row per payment (payment_intent_id is unique). `processed_webhook_events` lets the
 * webhook route claim each event exactly once (its primary key is the Stripe event ID).
 *
 * Author: Arixeva Labs <hello@arixevalabs.com>
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

const globalForDb = globalThis as unknown as { agentStoreDb?: DatabaseSync };

/**
 * The shared database, created on first use.
 *
 * @returns The open database (DEMO_DB_PATH, default .data/store.sqlite; ":memory:" in tests).
 */
export function getDb(): DatabaseSync {
  if (globalForDb.agentStoreDb) return globalForDb.agentStoreDb;
  const path = process.env.DEMO_DB_PATH || ".data/store.sqlite";
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      payment_intent_id TEXT NOT NULL UNIQUE,
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed')),
      failure_reason TEXT
    );
    CREATE TABLE IF NOT EXISTS processed_webhook_events (
      event_id TEXT PRIMARY KEY
    );
  `);
  globalForDb.agentStoreDb = db;
  return db;
}
