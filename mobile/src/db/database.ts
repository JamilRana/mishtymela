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
  }>(`SELECT id, idempotency_key, type, payload_json, created_at, attempts, last_error FROM sync_outbox WHERE synced_at IS NULL ORDER BY id ASC`);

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
    `SELECT COUNT(*) as cnt FROM sync_outbox WHERE synced_at IS NULL`
  );
  return row?.cnt ?? 0;
}

export async function markMutationSynced(idempotencyKey: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`UPDATE sync_outbox SET synced_at = ? WHERE idempotency_key = ?`, [
    new Date().toISOString(),
    idempotencyKey,
  ]);
}

export async function markMutationFailed(idempotencyKey: string, errorMsg: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE sync_outbox SET attempts = attempts + 1, last_error = ? WHERE idempotency_key = ?`,
    [errorMsg, idempotencyKey]
  );
}
