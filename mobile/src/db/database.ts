import * as SQLite from "expo-sqlite";
import type {
  Account,
  Category,
  Contact,
  DaySession,
  Order,
  OutboxMutation,
  OutboxMutationType,
  Product,
  TodaySummary,
  TxCategory,
} from "@/types/models";

let dbInstance: SQLite.SQLiteDatabase | null = null;

/**
 * Runs snapshot read-modify-write steps one at a time. Without this, two quick sales both read the same
 * snapshot and the second save overwrites the first.
 */
let snapshotChain: Promise<unknown> = Promise.resolve();
export function withSnapshotLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = snapshotChain.then(fn, fn);
  snapshotChain = run.catch(() => undefined);
  return run;
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  const db = await SQLite.openDatabaseAsync("mishty_mela_pos.db");
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS kv_cache (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sync_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      idempotency_key TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      synced_at TEXT
    );
  `);
  // Upgrade older installs: rejected entries and server reference numbers
  const cols = await db.getAllAsync<{ name: string }>("PRAGMA table_info(sync_outbox)");
  const names = cols.map((c) => c.name);
  if (!names.includes("rejected_at")) await db.execAsync("ALTER TABLE sync_outbox ADD COLUMN rejected_at TEXT");
  if (!names.includes("ref_no")) await db.execAsync("ALTER TABLE sync_outbox ADD COLUMN ref_no TEXT");
  dbInstance = db;
  return db;
}

export interface CachedSnapshot {
  products: Product[];
  categories: Category[];
  accounts: Account[];
  txCategories: TxCategory[];
  contacts: Contact[];
  orders: Order[];
  daySession: DaySession | null;
  todaySummary: TodaySummary;
  lastSyncedAt: string | null;
  /** Server time of the last pull; the next pull asks only for what changed since then. */
  pullCursor?: string | null;
  lastFullPullAt?: string | null;
}

const DEFAULT_SNAPSHOT: CachedSnapshot = {
  products: [],
  categories: [],
  accounts: [],
  txCategories: [],
  contacts: [],
  orders: [],
  daySession: null,
  todaySummary: { revenue: 0, collected: 0, due: 0, ordersCount: 0, expenses: 0 },
  lastSyncedAt: null,
};

export async function saveSnapshot(snapshot: CachedSnapshot): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO kv_cache (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    ["snapshot", JSON.stringify(snapshot), now]
  );
}

export async function loadSnapshot(): Promise<CachedSnapshot> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value_json: string }>(
    `SELECT value_json FROM kv_cache WHERE key = ?`,
    ["snapshot"]
  );
  if (!row) return DEFAULT_SNAPSHOT;
  try {
    return { ...DEFAULT_SNAPSHOT, ...JSON.parse(row.value_json) };
  } catch {
    return DEFAULT_SNAPSHOT;
  }
}

export async function enqueueMutation(
  idempotencyKey: string,
  type: OutboxMutationType,
  payload: unknown
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT OR IGNORE INTO sync_outbox (idempotency_key, type, payload_json, created_at) VALUES (?, ?, ?, ?)`,
    [idempotencyKey, type, JSON.stringify(payload), now]
  );
}

export async function getPendingMutations(): Promise<OutboxMutation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: number;
    idempotency_key: string;
    type: OutboxMutationType;
    payload_json: string;
    created_at: string;
    attempts: number;
    last_error: string | null;
  }>(`SELECT id, idempotency_key, type, payload_json, created_at, attempts, last_error FROM sync_outbox WHERE synced_at IS NULL AND rejected_at IS NULL ORDER BY id ASC`);

  return rows.map((r) => ({
    id: r.id,
    idempotencyKey: r.idempotency_key,
    type: r.type,
    payloadJson: r.payload_json,
    createdAt: r.created_at,
    attempts: r.attempts,
    lastError: r.last_error,
  }));
}

export async function getPendingCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM sync_outbox WHERE synced_at IS NULL AND rejected_at IS NULL`
  );
  return row?.cnt ?? 0;
}

export async function markMutationSynced(idempotencyKey: string, refNo?: string | null): Promise<void> {
  const db = await getDb();
  await db.runAsync(`UPDATE sync_outbox SET synced_at = ?, ref_no = ? WHERE idempotency_key = ?`, [
    new Date().toISOString(),
    refNo ?? null,
    idempotencyKey,
  ]);
}

export interface RejectedMutation {
  idempotencyKey: string;
  type: OutboxMutationType;
  createdAt: string;
  lastError: string | null;
}

/** The server refused this entry for good (retrying cannot help). It waits here for a person to decide. */
export async function markMutationRejected(idempotencyKey: string, errorMsg: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE sync_outbox SET rejected_at = ?, last_error = ?, attempts = attempts + 1 WHERE idempotency_key = ?`,
    [new Date().toISOString(), errorMsg, idempotencyKey]
  );
}

export async function getRejectedMutations(): Promise<RejectedMutation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ idempotency_key: string; type: OutboxMutationType; created_at: string; last_error: string | null }>(
    `SELECT idempotency_key, type, created_at, last_error FROM sync_outbox WHERE rejected_at IS NOT NULL AND synced_at IS NULL ORDER BY id ASC`
  );
  return rows.map((r) => ({ idempotencyKey: r.idempotency_key, type: r.type, createdAt: r.created_at, lastError: r.last_error }));
}

export async function discardMutation(idempotencyKey: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM sync_outbox WHERE idempotency_key = ?`, [idempotencyKey]);
}

/** Synced entries are only kept for two weeks. */
export async function pruneSyncedMutations(): Promise<void> {
  const db = await getDb();
  const cutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  await db.runAsync(`DELETE FROM sync_outbox WHERE synced_at IS NOT NULL AND synced_at < ?`, [cutoff]);
}

export async function markMutationFailed(idempotencyKey: string, errorMsg: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE sync_outbox SET attempts = attempts + 1, last_error = ? WHERE idempotency_key = ?`,
    [errorMsg, idempotencyKey]
  );
}

/** Remove everything stored on the phone for the signed-in user (cached data and unsynced queue). */
export async function clearLocalData(): Promise<void> {
  const db = await getDb();
  await db.execAsync("DELETE FROM kv_cache; DELETE FROM sync_outbox;");
}
