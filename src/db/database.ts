import * as SQLite from 'expo-sqlite';

const DB_NAME = 'almox.db';
let _db: SQLite.SQLiteDatabase | null = null;

/**
 * Abre o banco. No celular é imediato; no navegador (modo demonstração) o worker
 * do SQLite precisa terminar de carregar antes das chamadas síncronas.
 */
export async function openDb(): Promise<void> {
  if (_db) return;
  const isWeb = typeof document !== 'undefined';
  if (isWeb) await SQLite.openDatabaseAsync(DB_NAME);
  _db = SQLite.openDatabaseSync(DB_NAME);
}

/** Banco aberto (chame openDb() uma vez no início do app). */
export const db = new Proxy({} as SQLite.SQLiteDatabase, {
  get(_t, prop) {
    if (!_db) throw new Error('Banco não inicializado: chame openDb() antes.');
    const v = (_db as unknown as Record<string | symbol, unknown>)[prop];
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(_db) : v;
  },
});

const SCHEMA_VERSION = 1;

const MIGRATION_1 = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY NOT NULL,
  code TEXT NOT NULL UNIQUE,
  street TEXT NOT NULL,
  shelf TEXT NOT NULL,
  position TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS materials (
  id TEXT PRIMARY KEY NOT NULL,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT,
  unit TEXT NOT NULL DEFAULT 'UN',
  barcode TEXT,
  default_location_id TEXT REFERENCES locations(id),
  min_stock REAL NOT NULL DEFAULT 0,
  max_stock REAL,
  unit_cost REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_materials_barcode ON materials(barcode);

-- Saldo por endereço: um material pode estar em vários endereços.
CREATE TABLE IF NOT EXISTS stock_balances (
  material_id TEXT NOT NULL REFERENCES materials(id),
  location_id TEXT NOT NULL REFERENCES locations(id),
  quantity REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (material_id, location_id)
);

-- Livro razão imutável de movimentações.
CREATE TABLE IF NOT EXISTS movements (
  id TEXT PRIMARY KEY NOT NULL,
  material_id TEXT NOT NULL REFERENCES materials(id),
  type TEXT NOT NULL CHECK (type IN ('ENTRADA','SAIDA','TRANSFERENCIA','AJUSTE')),
  quantity REAL NOT NULL,
  from_location_id TEXT REFERENCES locations(id),
  to_location_id TEXT REFERENCES locations(id),
  balance_after REAL NOT NULL,
  reason TEXT,
  document TEXT,
  user_name TEXT NOT NULL,
  requisition_id TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_movements_material ON movements(material_id, created_at);
CREATE INDEX IF NOT EXISTS idx_movements_date ON movements(created_at);

CREATE TABLE IF NOT EXISTS requisitions (
  id TEXT PRIMARY KEY NOT NULL,
  number INTEGER NOT NULL UNIQUE,
  requester TEXT NOT NULL,
  department TEXT NOT NULL,
  status TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'NORMAL',
  notes TEXT,
  needed_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS requisition_items (
  id TEXT PRIMARY KEY NOT NULL,
  requisition_id TEXT NOT NULL REFERENCES requisitions(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL REFERENCES materials(id),
  qty_requested REAL NOT NULL,
  qty_served REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS docks (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  open_time TEXT NOT NULL DEFAULT '07:00',
  close_time TEXT NOT NULL DEFAULT '18:00',
  slot_minutes INTEGER NOT NULL DEFAULT 60,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('RECEBIMENTO','EXPEDICAO')),
  dock_id TEXT NOT NULL REFERENCES docks(id),
  partner TEXT NOT NULL,
  carrier TEXT,
  vehicle_plate TEXT,
  driver TEXT,
  document TEXT,
  volumes INTEGER,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'AGENDADO',
  arrived_at TEXT,
  finished_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appointments_start ON appointments(start_at);

CREATE TABLE IF NOT EXISTS inventory_counts (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ABERTO',
  created_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS inventory_count_items (
  id TEXT PRIMARY KEY NOT NULL,
  count_id TEXT NOT NULL REFERENCES inventory_counts(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL REFERENCES materials(id),
  location_id TEXT NOT NULL REFERENCES locations(id),
  expected REAL NOT NULL,
  counted REAL
);

-- Fila de saída para sincronização futura (outbox pattern).
CREATE TABLE IF NOT EXISTS sync_outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  op TEXT NOT NULL CHECK (op IN ('UPSERT','DELETE')),
  created_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;

export function migrate(): void {
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current < 1) {
    db.execSync(MIGRATION_1);
  }
  if (current < SCHEMA_VERSION) {
    db.execSync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  }
  db.execSync('PRAGMA foreign_keys = ON');
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function uuid(): string {
  // RFC4122 v4 sem dependências nativas.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function track(entity: string, entityId: string, op: 'UPSERT' | 'DELETE' = 'UPSERT'): void {
  db.runSync(
    'INSERT INTO sync_outbox (entity, entity_id, op, created_at) VALUES (?, ?, ?, ?)',
    entity,
    entityId,
    op,
    nowISO(),
  );
}

export function getSetting(key: string, fallback = ''): string {
  const r = db.getFirstSync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return r?.value ?? fallback;
}

export function setSetting(key: string, value: string): void {
  db.runSync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

const ALL_TABLES = [
  'sync_outbox',
  'inventory_count_items',
  'inventory_counts',
  'appointments',
  'docks',
  'requisition_items',
  'requisitions',
  'movements',
  'stock_balances',
  'materials',
  'locations',
];

export function wipeAll(): void {
  db.withTransactionSync(() => {
    for (const t of ALL_TABLES) db.execSync(`DELETE FROM ${t}`);
  });
}
