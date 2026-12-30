import { createClient, type Client, type InArgs, type InValue, type ResultSet } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_COMPANY } from '../../domain/company.ts';

// SQLite through libSQL: the same code talks to a Turso database (libsql://…) or to a local file (file:…).

// Foreign keys are declared but not relied on (a remote connection may not enable them):
// repositories delete child rows explicitly.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS company (
  id        INTEGER PRIMARY KEY CHECK (id = 1),
  name      TEXT NOT NULL DEFAULT '',
  document  TEXT NOT NULL DEFAULT '',
  address   TEXT NOT NULL DEFAULT '',
  city      TEXT NOT NULL DEFAULT '',
  phone     TEXT NOT NULL DEFAULT '',
  email     TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS products (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL,
  description  TEXT    NOT NULL DEFAULT '',
  price_cents  INTEGER NOT NULL CHECK (price_cents >= 0),
  active       INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customers (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  document    TEXT    NOT NULL DEFAULT '',
  phone       TEXT    NOT NULL DEFAULT '',
  email       TEXT    NOT NULL DEFAULT '',
  address     TEXT    NOT NULL DEFAULT '',
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- customer_* columns are a snapshot taken at sale time, so editing a customer never changes past receipts.
-- id is internal (it feeds the receipt number); uuid (v7) is the only identifier exposed by the API and URLs,
-- so a sale can't be reached by guessing the next number.
CREATE TABLE IF NOT EXISTS sales (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  uuid               TEXT    NOT NULL UNIQUE,
  customer_id        INTEGER NOT NULL REFERENCES customers(id),
  customer_name      TEXT    NOT NULL,
  customer_document  TEXT    NOT NULL DEFAULT '',
  customer_phone     TEXT    NOT NULL DEFAULT '',
  customer_email     TEXT    NOT NULL DEFAULT '',
  customer_address   TEXT    NOT NULL DEFAULT '',
  date               TEXT    NOT NULL,
  payment_method     TEXT    NOT NULL,
  notes              TEXT    NOT NULL DEFAULT '',
  subtotal_cents     INTEGER NOT NULL,
  discount_cents     INTEGER NOT NULL DEFAULT 0,
  total_cents        INTEGER NOT NULL,
  created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT,
  paid_at            TEXT
);

CREATE TABLE IF NOT EXISTS sale_items (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id           INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id        INTEGER REFERENCES products(id),
  description       TEXT    NOT NULL,
  quantity          INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents  INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  subtotal_cents    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales(customer_id);
`;

export interface DatabaseConfig {
  /** libsql://<db>.turso.io (Turso), file:path/to.db (local file) or :memory: (tests). */
  url: string;
  authToken?: string;
}

export type Database = Client;

/** Opens the database and applies the schema. */
export async function openDatabase({ url, authToken }: DatabaseConfig): Promise<Database> {
  if (url.startsWith('file:')) {
    const file = url.startsWith('file://') ? fileURLToPath(url) : url.slice('file:'.length);
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  const db = createClient({ url, authToken: authToken || undefined });
  await db.executeMultiple(SCHEMA);
  await addMissingColumns(db);
  await seedCompany(db);
  return db;
}

/**
 * Brings tables created by an older version up to date: CREATE TABLE IF NOT EXISTS leaves them as they are.
 * Only adds nullable columns, so existing rows are kept.
 */
async function addMissingColumns(db: Database): Promise<void> {
  const hasPaidAt = async () => (await all<{ name: string }>(db, 'PRAGMA table_info(sales)')).some((c) => c.name === 'paid_at');
  if (await hasPaidAt()) return;
  try {
    await db.execute('ALTER TABLE sales ADD COLUMN paid_at TEXT');
  } catch (err) {
    // Another instance starting at the same time may have added it first.
    if (!(await hasPaidAt())) throw err;
  }
}

/** Creates the single company row with the default issuer data; an existing row is left untouched. */
async function seedCompany(db: Database): Promise<void> {
  const c = DEFAULT_COMPANY;
  await db.execute({
    sql: 'INSERT OR IGNORE INTO company (id, name, document, address, city, phone, email) VALUES (1, ?, ?, ?, ?, ?, ?)',
    args: [c.name, c.document, c.address, c.city, c.phone, c.email],
  });
}

/** Result rows as plain objects ({ column: value }). */
export const toObjects = <T>(rs: ResultSet): T[] =>
  rs.rows.map((row) => Object.fromEntries(rs.columns.map((col, i) => [col, row[i]])) as T);

/**
 * Runs one statement and returns its rows as plain objects.
 * T describes the selected columns: it is trusted, not checked, so keep it in step with the SQL.
 */
export async function all<T>(db: Database, sql: string, args: InArgs = []): Promise<T[]> {
  return toObjects<T>(await db.execute({ sql, args }));
}

/** Runs one statement and returns its first row (or undefined). */
export async function one<T>(db: Database, sql: string, args: InArgs = []): Promise<T | undefined> {
  return (await all<T>(db, sql, args))[0];
}

/**
 * Reads one page of rows plus the total count, in a single round trip.
 * rows must use :limit and :offset; count must select a `total` column. Both take args.
 */
export async function pageOf<T>(
  db: Database,
  { rows, count, args = {}, limit, offset }: {
    rows: string; count: string; args?: Record<string, InValue>; limit: number; offset: number;
  },
): Promise<{ items: T[]; total: number }> {
  const [items, totals] = await db.batch([
    { sql: rows, args: { ...args, limit, offset } },
    { sql: count, args },
  ], 'read');
  return { items: toObjects<T>(items), total: toObjects<{ total: number }>(totals)[0].total };
}

/** Runs one statement and returns the number of rows it changed. */
export async function run(db: Database, sql: string, args: InArgs = []): Promise<number> {
  return (await db.execute({ sql, args })).rowsAffected;
}
