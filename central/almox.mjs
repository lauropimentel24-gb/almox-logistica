// server.js
import { Buffer } from "node:buffer";
import { createServer } from "node:http";
import {
  randomBytes,
  createHash,
  scryptSync,
  scrypt,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv
} from "node:crypto";
import { promisify } from "node:util";
import { readFileSync, writeFileSync, existsSync as existsSync2, unlinkSync } from "node:fs";
import { resolve as resolve2, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync as DatabaseSync2 } from "node:sqlite";

// sqlite.js
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";
var root = resolve(process.env.ALMOX_DIR || "dados");
mkdirSync(root, { recursive: true, mode: 448 });
function pathFor(org2) {
  if (!/^[a-z0-9][a-z0-9_-]{1,35}$/.test(org2)) throw Error("Empresa inv\xE1lida");
  return resolve(root, org2 + ".sqlite");
}
var pool = /* @__PURE__ */ new Map();
var active;
function select(org2, create = false) {
  const path = pathFor(org2);
  if (!pool.has(org2)) {
    if (!create && !existsSync(path)) return false;
    const db2 = new DatabaseSync(path);
    db2.exec("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000");
    pool.set(org2, db2);
  }
  active = pool.get(org2);
  return true;
}
var exec = (s) => active.exec(s);
var run = (s, ...p) => active.prepare(s).run(...p.map((v) => v ?? null));
var one = (s, ...p) => active.prepare(s).get(...p) ?? null;
var all = (s, ...p) => active.prepare(s).all(...p);
var depth = 0;
function tx(fn) {
  const name = "s" + depth++;
  try {
    exec("SAVEPOINT " + name);
    try {
      const out = fn();
      exec("RELEASE " + name);
      return out;
    } catch (e) {
      exec("ROLLBACK TO " + name + "; RELEASE " + name);
      throw e;
    }
  } finally {
    depth--;
  }
}
function openDatabaseSync() {
  return { execSync: exec, runSync: run, getFirstSync: one, getAllSync: all, withTransactionSync: tx };
}
async function openDatabaseAsync() {
}

// ../src/db/database.ts
var DB_NAME = "almox.db";
var _db = null;
async function openDb() {
  if (_db) return;
  const isWeb = typeof document !== "undefined";
  if (isWeb) await openDatabaseAsync(DB_NAME);
  _db = openDatabaseSync(DB_NAME);
}
var db = new Proxy({}, {
  get(_t, prop) {
    if (!_db) throw new Error("Banco n\xE3o inicializado: chame openDb() antes.");
    const v = _db[prop];
    return typeof v === "function" ? v.bind(_db) : v;
  }
});
var SCHEMA_VERSION = 1;
var MIGRATION_1 = `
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

-- Saldo por endere\xE7o: um material pode estar em v\xE1rios endere\xE7os.
CREATE TABLE IF NOT EXISTS stock_balances (
  material_id TEXT NOT NULL REFERENCES materials(id),
  location_id TEXT NOT NULL REFERENCES locations(id),
  quantity REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (material_id, location_id)
);

-- Livro raz\xE3o imut\xE1vel de movimenta\xE7\xF5es.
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

-- Fila de sa\xEDda para sincroniza\xE7\xE3o futura (outbox pattern).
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
function migrate() {
  const row = db.getFirstSync("PRAGMA user_version");
  const current = row?.user_version ?? 0;
  if (current < 1) {
    db.execSync(MIGRATION_1);
  }
  if (current < SCHEMA_VERSION) {
    db.execSync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  }
  db.execSync("PRAGMA foreign_keys = ON");
}
function nowISO() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : r & 3 | 8;
    return v.toString(16);
  });
}
function track(entity, entityId, op = "UPSERT") {
  db.runSync(
    "INSERT INTO sync_outbox (entity, entity_id, op, created_at) VALUES (?, ?, ?, ?)",
    entity,
    entityId,
    op,
    nowISO()
  );
}
function getSetting(key, fallback = "") {
  const r = db.getFirstSync("SELECT value FROM settings WHERE key = ?", key);
  return r?.value ?? fallback;
}
function setSetting(key, value) {
  db.runSync(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value
  );
}
var ALL_TABLES = [
  "sync_outbox",
  "inventory_count_items",
  "inventory_counts",
  "appointments",
  "docks",
  "requisition_items",
  "requisitions",
  "movements",
  "stock_balances",
  "materials",
  "locations"
];
function wipeAll() {
  db.withTransactionSync(() => {
    for (const t of ALL_TABLES) db.execSync(`DELETE FROM ${t}`);
  });
}

// ../src/db/repo.ts
var BusinessError = class extends Error {
};
function currentUser() {
  return getSetting("user_name", "Almoxarife");
}
function listLocations() {
  return db.getAllSync("SELECT * FROM locations ORDER BY code");
}
function locationCode(street, shelf, position) {
  return `${street.trim().toUpperCase()}-${shelf.trim().padStart(2, "0")}-${position.trim().padStart(2, "0")}`;
}
function saveLocation(input) {
  const code = locationCode(input.street, input.shelf, input.position);
  const dup = db.getFirstSync("SELECT id FROM locations WHERE code = ?", code);
  if (dup && dup.id !== input.id) throw new BusinessError(`Endere\xE7o ${code} j\xE1 existe.`);
  const id = input.id ?? uuid();
  db.runSync(
    `INSERT INTO locations (id, code, street, shelf, position, description) VALUES (?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET code=excluded.code, street=excluded.street, shelf=excluded.shelf,
       position=excluded.position, description=excluded.description`,
    id,
    code,
    input.street.trim().toUpperCase(),
    input.shelf.trim(),
    input.position.trim(),
    input.description
  );
  track("locations", id);
  return id;
}
var MATERIAL_SELECT = `
  SELECT m.*, COALESCE((SELECT SUM(quantity) FROM stock_balances sb WHERE sb.material_id = m.id), 0) AS quantity,
         l.code AS location_code
  FROM materials m LEFT JOIN locations l ON l.id = m.default_location_id
  WHERE m.deleted = 0`;
function listMaterials(search = "", onlyLow = false) {
  const q = `%${search.trim()}%`;
  const rows = db.getAllSync(
    `${MATERIAL_SELECT} AND (m.name LIKE ? OR m.sku LIKE ? OR IFNULL(m.barcode,'') LIKE ? OR IFNULL(m.category,'') LIKE ?)
     ORDER BY m.name`,
    q,
    q,
    q,
    q
  );
  return onlyLow ? rows.filter((r) => r.quantity <= r.min_stock) : rows;
}
function getMaterial(id) {
  return db.getFirstSync(`${MATERIAL_SELECT} AND m.id = ?`, id);
}
function saveMaterial(input) {
  const sku = input.sku.trim().toUpperCase();
  if (!sku) throw new BusinessError("Informe o SKU.");
  if (!input.name.trim()) throw new BusinessError("Informe a descri\xE7\xE3o do material.");
  if (input.min_stock < 0) throw new BusinessError("Estoque m\xEDnimo n\xE3o pode ser negativo.");
  if (input.max_stock != null && input.max_stock < input.min_stock)
    throw new BusinessError("Estoque m\xE1ximo deve ser maior ou igual ao m\xEDnimo.");
  if (![input.min_stock, input.max_stock ?? 0, input.unit_cost].every(Number.isFinite) || input.unit_cost < 0)
    throw new BusinessError("Informe limites e custo v\xE1lidos e n\xE3o negativos.");
  if (db.getFirstSync(
    `SELECT 1 FROM materials WHERE deleted = 0 AND id <> ? AND
      (UPPER(barcode) = ? OR UPPER(sku) = UPPER(?))`,
    input.id ?? "",
    sku,
    input.barcode?.trim() ?? ""
  )) throw new BusinessError("SKU e c\xF3digo de barras n\xE3o podem identificar materiais diferentes.");
  if (input.id && getMaterial(input.id)?.unit !== input.unit.trim().toUpperCase() && db.getFirstSync("SELECT 1 FROM movements WHERE material_id = ? LIMIT 1", input.id))
    throw new BusinessError("Unidade com movimenta\xE7\xF5es registradas. Crie outro SKU para mudar a unidade.");
  const dup = db.getFirstSync("SELECT id FROM materials WHERE sku = ?", sku);
  if (dup && dup.id !== input.id) throw new BusinessError(`SKU ${sku} j\xE1 cadastrado.`);
  if (input.barcode) {
    const dupBc = db.getFirstSync(
      "SELECT id FROM materials WHERE barcode = ? AND deleted = 0",
      input.barcode.trim()
    );
    if (dupBc && dupBc.id !== input.id) throw new BusinessError("C\xF3digo de barras j\xE1 usado em outro material.");
  }
  const id = input.id ?? uuid();
  const now = nowISO();
  db.runSync(
    `INSERT INTO materials (id, sku, name, description, category, unit, barcode, default_location_id,
        min_stock, max_stock, unit_cost, created_at, updated_at, deleted)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0)
     ON CONFLICT(id) DO UPDATE SET sku=excluded.sku, name=excluded.name, description=excluded.description,
        category=excluded.category, unit=excluded.unit, barcode=excluded.barcode,
        default_location_id=excluded.default_location_id, min_stock=excluded.min_stock,
        max_stock=excluded.max_stock, unit_cost=excluded.unit_cost, updated_at=excluded.updated_at`,
    id,
    sku,
    input.name.trim(),
    input.description || null,
    input.category?.trim() || null,
    input.unit.trim().toUpperCase() || "UN",
    input.barcode?.trim() || null,
    input.default_location_id,
    input.min_stock,
    input.max_stock,
    input.unit_cost,
    now,
    now
  );
  track("materials", id);
  return id;
}
function getBalances(materialId) {
  return db.getAllSync(
    `SELECT sb.material_id, sb.location_id, l.code AS location_code, sb.quantity
     FROM stock_balances sb JOIN locations l ON l.id = sb.location_id
     WHERE sb.material_id = ? AND sb.quantity <> 0 ORDER BY l.code`,
    materialId
  );
}
function balanceAt(materialId, locationId) {
  return db.getFirstSync(
    "SELECT quantity FROM stock_balances WHERE material_id = ? AND location_id = ?",
    materialId,
    locationId
  )?.quantity ?? 0;
}
function addBalance(materialId, locationId, delta) {
  db.runSync(
    `INSERT INTO stock_balances (material_id, location_id, quantity, updated_at) VALUES (?,?,?,?)
     ON CONFLICT(material_id, location_id) DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = excluded.updated_at`,
    materialId,
    locationId,
    delta,
    nowISO()
  );
  db.runSync(
    `UPDATE inventory_count_items SET counted=NULL, expected=(
       SELECT quantity FROM stock_balances WHERE material_id=? AND location_id=?)
     WHERE material_id=? AND location_id=? AND count_id IN
       (SELECT id FROM inventory_counts WHERE status='ABERTO')`,
    materialId,
    locationId,
    materialId,
    locationId
  );
  track("stock_balances", `${materialId}:${locationId}`);
}
function totalBalance(materialId) {
  return db.getFirstSync(
    "SELECT COALESCE(SUM(quantity),0) AS q FROM stock_balances WHERE material_id = ?",
    materialId
  )?.q ?? 0;
}
function applyMovement(input) {
  const { material_id, type } = input;
  if (!db.getFirstSync("SELECT 1 FROM materials WHERE id=? AND deleted=0", material_id))
    throw new BusinessError("Material inativo ou inexistente.");
  const qty2 = Number(input.quantity);
  if (!Number.isFinite(qty2) || type !== "AJUSTE" && qty2 <= 0)
    throw new BusinessError("Quantidade deve ser maior que zero.");
  if (type === "AJUSTE" && qty2 < 0) throw new BusinessError("Saldo contado n\xE3o pode ser negativo.");
  let movedQty = qty2;
  let from = null;
  let to = null;
  switch (type) {
    case "ENTRADA":
      if (!input.to_location_id) throw new BusinessError("Informe o endere\xE7o de destino.");
      to = input.to_location_id;
      addBalance(material_id, to, qty2);
      break;
    case "SAIDA": {
      if (!input.from_location_id) throw new BusinessError("Informe o endere\xE7o de origem.");
      from = input.from_location_id;
      const avail = balanceAt(material_id, from);
      if (qty2 > avail) throw new BusinessError(`Saldo insuficiente no endere\xE7o (dispon\xEDvel: ${fmtNum(avail)}).`);
      addBalance(material_id, from, -qty2);
      break;
    }
    case "TRANSFERENCIA": {
      if (!input.from_location_id || !input.to_location_id)
        throw new BusinessError("Informe origem e destino.");
      if (input.from_location_id === input.to_location_id)
        throw new BusinessError("Origem e destino devem ser diferentes.");
      from = input.from_location_id;
      to = input.to_location_id;
      const avail = balanceAt(material_id, from);
      if (qty2 > avail) throw new BusinessError(`Saldo insuficiente na origem (dispon\xEDvel: ${fmtNum(avail)}).`);
      addBalance(material_id, from, -qty2);
      addBalance(material_id, to, qty2);
      break;
    }
    case "AJUSTE": {
      const loc = input.to_location_id ?? input.from_location_id;
      if (!loc) throw new BusinessError("Informe o endere\xE7o do ajuste.");
      const before = balanceAt(material_id, loc);
      movedQty = qty2 - before;
      if (movedQty === 0) return null;
      to = loc;
      addBalance(material_id, loc, movedQty);
      break;
    }
  }
  const id = uuid();
  db.runSync(
    `INSERT INTO movements (id, material_id, type, quantity, from_location_id, to_location_id, balance_after,
       reason, document, user_name, requisition_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    material_id,
    type,
    movedQty,
    from,
    to,
    totalBalance(material_id),
    input.reason || null,
    input.document || null,
    input.user_name ?? currentUser(),
    input.requisition_id ?? null,
    input.created_at ?? nowISO()
  );
  track("movements", id);
  return id;
}
function registerMovement(input) {
  db.withTransactionSync(() => {
    applyMovement(input);
  });
}
function listMovements(opts = {}) {
  const where = [];
  const params = [];
  if (opts.materialId) {
    where.push("mv.material_id = ?");
    params.push(opts.materialId);
  }
  if (opts.type) {
    where.push("mv.type = ?");
    params.push(opts.type);
  }
  params.push(opts.limit ?? 200);
  return db.getAllSync(
    `SELECT mv.*, m.name AS material_name, m.sku AS material_sku, m.unit,
            lf.code AS from_code, lt.code AS to_code
     FROM movements mv JOIN materials m ON m.id = mv.material_id
     LEFT JOIN locations lf ON lf.id = mv.from_location_id
     LEFT JOIN locations lt ON lt.id = mv.to_location_id
     ${where.length ? "WHERE " + where.join(" AND ") : ""}
     ORDER BY mv.created_at DESC LIMIT ?`,
    ...params
  );
}
function listRequisitions(status) {
  return db.getAllSync(
    `SELECT r.*, (SELECT COUNT(*) FROM requisition_items i WHERE i.requisition_id = r.id) AS item_count
     FROM requisitions r ${status ? "WHERE r.status = ?" : ""}
     ORDER BY CASE r.status WHEN 'PENDENTE' THEN 0 WHEN 'APROVADA' THEN 1 ELSE 2 END,
              CASE r.priority WHEN 'URGENTE' THEN 0 WHEN 'ALTA' THEN 1 WHEN 'NORMAL' THEN 2 ELSE 3 END,
              r.created_at DESC`,
    ...status ? [status] : []
  );
}
function getRequisition(id) {
  return db.getFirstSync("SELECT * FROM requisitions WHERE id = ?", id);
}
function getRequisitionItems(id) {
  return db.getAllSync(
    `SELECT i.*, m.name AS material_name, m.sku AS material_sku, m.unit,
       COALESCE((SELECT SUM(quantity) FROM stock_balances sb WHERE sb.material_id = m.id),0) AS available
     FROM requisition_items i JOIN materials m ON m.id = i.material_id
     WHERE i.requisition_id = ? ORDER BY m.name`,
    id
  );
}
function createRequisition(input) {
  if (!input.requester.trim()) throw new BusinessError("Informe o solicitante.");
  if (!input.department.trim()) throw new BusinessError("Informe o setor / centro de custo.");
  if (input.items.length === 0) throw new BusinessError("Adicione pelo menos um item.");
  if (input.items.some((i) => !Number.isFinite(i.qty) || !(i.qty > 0))) throw new BusinessError("Quantidades devem ser maiores que zero.");
  const id = uuid();
  const now = input.created_at ?? nowISO();
  db.withTransactionSync(() => {
    const next = db.getFirstSync("SELECT COALESCE(MAX(number), 1000) + 1 AS n FROM requisitions")?.n ?? 1001;
    db.runSync(
      `INSERT INTO requisitions (id, number, requester, department, status, priority, notes, needed_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      id,
      next,
      input.requester.trim(),
      input.department.trim(),
      input.status ?? "PENDENTE",
      input.priority,
      input.notes || null,
      input.needed_by || null,
      now,
      now
    );
    for (const it of input.items) {
      db.runSync(
        "INSERT INTO requisition_items (id, requisition_id, material_id, qty_requested, qty_served) VALUES (?,?,?,?,0)",
        uuid(),
        id,
        it.material_id,
        it.qty
      );
    }
    track("requisitions", id);
  });
  return id;
}
function setRequisitionStatus(id, status) {
  db.runSync("UPDATE requisitions SET status = ?, updated_at = ? WHERE id = ?", status, nowISO(), id);
  track("requisitions", id);
}
function fulfillRequisition(id) {
  const req = getRequisition(id);
  if (!req) throw new BusinessError("Requisi\xE7\xE3o n\xE3o encontrada.");
  if (req.status !== "APROVADA") throw new BusinessError("Somente requisi\xE7\xF5es aprovadas podem ser atendidas.");
  let partial = false;
  db.withTransactionSync(() => {
    for (const item of getRequisitionItems(id)) {
      let remaining = item.qty_requested - item.qty_served;
      const mat = getMaterial(item.material_id);
      const balances = getBalances(item.material_id).filter((b) => b.quantity > 0).sort(
        (a, b) => a.location_id === mat?.default_location_id ? -1 : b.location_id === mat?.default_location_id ? 1 : b.quantity - a.quantity
      );
      let served = 0;
      for (const b of balances) {
        if (remaining <= 0) break;
        const take2 = Math.min(remaining, b.quantity);
        applyMovement({
          material_id: item.material_id,
          type: "SAIDA",
          quantity: take2,
          from_location_id: b.location_id,
          reason: `Requisi\xE7\xE3o ${req.department}`,
          document: `REQ-${req.number}`,
          requisition_id: id
        });
        remaining -= take2;
        served += take2;
      }
      if (remaining > 0) partial = true;
      db.runSync("UPDATE requisition_items SET qty_served = qty_served + ? WHERE id = ?", served, item.id);
    }
    db.runSync(
      "UPDATE requisitions SET status = ?, updated_at = ? WHERE id = ?",
      partial ? "APROVADA" : "ATENDIDA",
      nowISO(),
      id
    );
    track("requisitions", id);
  });
  return { partial };
}
function listDocks(onlyActive = true) {
  return db.getAllSync(`SELECT * FROM docks ${onlyActive ? "WHERE active = 1" : ""} ORDER BY name`);
}
function saveDock(input) {
  if (!input.name.trim()) throw new BusinessError("Informe o nome da doca.");
  if (!/^\d{2}:\d{2}$/.test(input.open_time) || !/^\d{2}:\d{2}$/.test(input.close_time))
    throw new BusinessError("Hor\xE1rios no formato HH:MM.");
  if (input.open_time >= input.close_time) throw new BusinessError("Abertura deve ser antes do fechamento.");
  if (!(input.slot_minutes >= 15)) throw new BusinessError("Janela m\xEDnima de 15 minutos.");
  const id = input.id ?? uuid();
  db.runSync(
    `INSERT INTO docks (id, name, type, open_time, close_time, slot_minutes, active) VALUES (?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, type=excluded.type, open_time=excluded.open_time,
       close_time=excluded.close_time, slot_minutes=excluded.slot_minutes, active=excluded.active`,
    id,
    input.name.trim(),
    input.type,
    input.open_time,
    input.close_time,
    input.slot_minutes,
    input.active
  );
  track("docks", id);
  return id;
}
function listAppointments(fromISO, toISO, dockId) {
  return db.getAllSync(
    `SELECT a.*, d.name AS dock_name FROM appointments a JOIN docks d ON d.id = a.dock_id
     WHERE a.start_at < ? AND a.end_at > ? ${dockId ? "AND a.dock_id = ?" : ""}
     ORDER BY a.start_at`,
    toISO,
    fromISO,
    ...dockId ? [dockId] : []
  );
}
function getAppointment(id) {
  return db.getFirstSync(
    "SELECT a.*, d.name AS dock_name FROM appointments a JOIN docks d ON d.id = a.dock_id WHERE a.id = ?",
    id
  );
}
var BLOCKING = "('AGENDADO','CHEGOU','EM_DOCA','CONCLUIDO')";
function findConflict(dockId, startISO, endISO, ignoreId) {
  return db.getFirstSync(
    `SELECT a.*, d.name AS dock_name FROM appointments a JOIN docks d ON d.id = a.dock_id
     WHERE a.dock_id = ? AND a.status IN ${BLOCKING} AND a.start_at < ? AND a.end_at > ? AND a.id <> ?
     LIMIT 1`,
    dockId,
    endISO,
    startISO,
    ignoreId ?? ""
  );
}
function saveAppointment(input) {
  if (!input.partner.trim())
    throw new BusinessError(input.type === "RECEBIMENTO" ? "Informe o fornecedor." : "Informe o cliente.");
  if (input.end_at <= input.start_at) throw new BusinessError("Hor\xE1rio final deve ser ap\xF3s o inicial.");
  const dock = db.getFirstSync("SELECT * FROM docks WHERE id = ?", input.dock_id);
  if (!dock) throw new BusinessError("Selecione uma doca.");
  if (dock.type !== "MISTA" && dock.type !== input.type)
    throw new BusinessError(`A ${dock.name} \xE9 exclusiva para ${dock.type === "RECEBIMENTO" ? "recebimento" : "expedi\xE7\xE3o"}.`);
  const conflict = findConflict(input.dock_id, input.start_at, input.end_at, input.id);
  if (conflict)
    throw new BusinessError(`Conflito com agendamento de ${conflict.partner} na ${conflict.dock_name}.`);
  const id = input.id ?? uuid();
  const now = nowISO();
  db.runSync(
    `INSERT INTO appointments (id, type, dock_id, partner, carrier, vehicle_plate, driver, document, volumes,
       start_at, end_at, status, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET type=excluded.type, dock_id=excluded.dock_id, partner=excluded.partner,
       carrier=excluded.carrier, vehicle_plate=excluded.vehicle_plate, driver=excluded.driver,
       document=excluded.document, volumes=excluded.volumes, start_at=excluded.start_at, end_at=excluded.end_at,
       notes=excluded.notes, updated_at=excluded.updated_at`,
    id,
    input.type,
    input.dock_id,
    input.partner.trim(),
    input.carrier || null,
    input.vehicle_plate?.toUpperCase() || null,
    input.driver || null,
    input.document || null,
    input.volumes,
    input.start_at,
    input.end_at,
    input.status ?? "AGENDADO",
    input.notes || null,
    now,
    now
  );
  track("appointments", id);
  return id;
}
function setAppointmentStatus(id, status, at = nowISO()) {
  const extra = status === "CHEGOU" || status === "EM_DOCA" ? ", arrived_at = COALESCE(arrived_at, ?)" : status === "CONCLUIDO" ? ", finished_at = ?" : "";
  db.runSync(
    `UPDATE appointments SET status = ?, updated_at = ? ${extra} WHERE id = ?`,
    ...extra ? [status, nowISO(), at, id] : [status, nowISO(), id]
  );
  track("appointments", id);
}
function dockSlots(dock, day2, ignoreId) {
  const [oh, om] = dock.open_time.split(":").map(Number);
  const [ch, cm] = dock.close_time.split(":").map(Number);
  const start = new Date(day2);
  start.setHours(oh, om, 0, 0);
  const end = new Date(day2);
  end.setHours(ch, cm, 0, 0);
  const busy = listAppointments(start.toISOString(), end.toISOString(), dock.id).filter(
    (a) => a.id !== ignoreId && ["AGENDADO", "CHEGOU", "EM_DOCA", "CONCLUIDO"].includes(a.status)
  );
  const slots = [];
  const now = Date.now();
  for (let t = start.getTime(); t + dock.slot_minutes * 6e4 <= end.getTime(); t += dock.slot_minutes * 6e4) {
    const s = new Date(t);
    const e = new Date(t + dock.slot_minutes * 6e4);
    const b = busy.find((a) => new Date(a.start_at) < e && new Date(a.end_at) > s) ?? null;
    slots.push({ start: s, end: e, busy: b, past: e.getTime() < now });
  }
  return slots;
}
function listCounts() {
  return db.getAllSync(
    `SELECT c.*, COUNT(i.id) AS total, SUM(CASE WHEN i.counted IS NOT NULL THEN 1 ELSE 0 END) AS counted_items,
       SUM(CASE WHEN i.counted IS NOT NULL AND i.counted <> i.expected THEN 1 ELSE 0 END) AS divergent
     FROM inventory_counts c LEFT JOIN inventory_count_items i ON i.count_id = c.id
     GROUP BY c.id ORDER BY c.created_at DESC`
  );
}
function openCount(name, filter = {}) {
  const id = uuid();
  db.withTransactionSync(() => {
    db.runSync(
      "INSERT INTO inventory_counts (id, name, status, created_at) VALUES (?,?,?,?)",
      id,
      name.trim() || "Invent\xE1rio",
      "ABERTO",
      nowISO()
    );
    const rows = db.getAllSync(
      `SELECT x.material_id, x.location_id, COALESCE(sb.quantity, 0) AS quantity FROM (
         SELECT material_id, location_id FROM stock_balances WHERE quantity <> 0
         UNION SELECT id, default_location_id FROM materials WHERE deleted = 0 AND default_location_id IS NOT NULL
       ) x
       JOIN materials m ON m.id = x.material_id AND m.deleted = 0
       JOIN locations l ON l.id = x.location_id
       LEFT JOIN stock_balances sb ON sb.material_id = x.material_id AND sb.location_id = x.location_id
       WHERE (? = '' OR l.street = ?) AND (? = '' OR m.category = ?)`,
      filter.street ?? "",
      filter.street ?? "",
      filter.category ?? "",
      filter.category ?? ""
    );
    if (rows.length === 0) throw new BusinessError("Nenhum item encontrado para o filtro informado.");
    for (const r of rows) {
      db.runSync(
        "INSERT INTO inventory_count_items (id, count_id, material_id, location_id, expected, counted) VALUES (?,?,?,?,?,NULL)",
        uuid(),
        id,
        r.material_id,
        r.location_id,
        r.quantity
      );
    }
    track("inventory_counts", id);
  });
  return id;
}
function getCount(id) {
  return db.getFirstSync("SELECT * FROM inventory_counts WHERE id = ?", id);
}
function getCountItems(id) {
  return db.getAllSync(
    `SELECT i.*, m.name AS material_name, m.sku AS material_sku, m.unit, m.barcode, l.code AS location_code
     FROM inventory_count_items i JOIN materials m ON m.id = i.material_id JOIN locations l ON l.id = i.location_id
     WHERE i.count_id = ? ORDER BY l.code, m.name`,
    id
  );
}
function setCounted(itemId, counted) {
  if (counted != null && (!Number.isFinite(counted) || counted < 0)) throw new BusinessError("Contagem inv\xE1lida.");
  const result = db.runSync(
    `UPDATE inventory_count_items SET counted=? WHERE id=? AND count_id IN
      (SELECT id FROM inventory_counts WHERE status='ABERTO')`,
    counted,
    itemId
  );
  if (!result.changes) throw new BusinessError("Contagem encerrada ou inexistente.");
}
function finishCount(id) {
  let adjustments = 0;
  let stale = false;
  db.withTransactionSync(() => {
    if (getCount(id)?.status !== "ABERTO") throw new BusinessError("Invent\xE1rio encerrado ou inexistente.");
    const items = getCountItems(id);
    for (const i of items) {
      const current = balanceAt(i.material_id, i.location_id);
      if (i.expected !== current) {
        db.runSync("UPDATE inventory_count_items SET expected=?, counted=NULL WHERE id=?", current, i.id);
        stale = true;
      }
    }
    if (stale) return;
    if (items.some((i) => i.counted == null)) throw new BusinessError("Ainda h\xE1 itens sem contagem. Reconte os pendentes.");
    db.runSync("UPDATE inventory_counts SET status = 'FINALIZADO', finished_at = ? WHERE id = ?", nowISO(), id);
    for (const i of items) {
      if (i.counted !== i.expected) {
        applyMovement({
          material_id: i.material_id,
          type: "AJUSTE",
          quantity: i.counted,
          to_location_id: i.location_id,
          reason: "Ajuste de invent\xE1rio",
          document: `INV-${id.slice(0, 6).toUpperCase()}`
        });
        adjustments++;
      }
    }
    track("inventory_counts", id);
  });
  if (stale) throw new BusinessError("O saldo mudou. Reconte os itens pendentes antes de finalizar.");
  return { adjustments };
}
function dashboard() {
  const mats = listMaterials();
  const startDay = /* @__PURE__ */ new Date();
  startDay.setHours(0, 0, 0, 0);
  const endDay = new Date(startDay.getTime() + 864e5);
  const mv = db.getAllSync(
    "SELECT type, COUNT(*) AS n FROM movements WHERE created_at >= ? AND created_at < ? GROUP BY type",
    startDay.toISOString(),
    endDay.toISOString()
  );
  const movementsToday = { ENTRADA: 0, SAIDA: 0, TRANSFERENCIA: 0, AJUSTE: 0 };
  mv.forEach((r) => movementsToday[r.type] = r.n);
  const reqs = db.getAllSync(
    "SELECT status, COUNT(*) AS n FROM requisitions GROUP BY status"
  );
  const reqCount = (s) => reqs.find((r) => r.status === s)?.n ?? 0;
  const appointmentsToday = listAppointments(startDay.toISOString(), endDay.toISOString()).filter(
    (a) => a.status !== "CANCELADO"
  );
  const dockOccupancy = listDocks().map((dock) => {
    const [oh, om] = dock.open_time.split(":").map(Number);
    const [ch, cm] = dock.close_time.split(":").map(Number);
    const totalMinutes = ch * 60 + cm - (oh * 60 + om);
    const usedMinutes = appointmentsToday.filter((a) => a.dock_id === dock.id && a.status !== "NAO_COMPARECEU").reduce((s, a) => s + (new Date(a.end_at).getTime() - new Date(a.start_at).getTime()) / 6e4, 0);
    return { dock, usedMinutes, totalMinutes };
  });
  const lastCount = db.getFirstSync(
    "SELECT id FROM inventory_counts WHERE status = 'FINALIZADO' ORDER BY finished_at DESC LIMIT 1"
  );
  let lastAccuracy = null;
  if (lastCount) {
    const r = db.getFirstSync(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN counted = expected THEN 1 ELSE 0 END) AS ok FROM inventory_count_items WHERE count_id = ?",
      lastCount.id
    );
    if (r && r.total > 0) lastAccuracy = r.ok / r.total * 100;
  }
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const punct = db.getFirstSync(
    `SELECT COUNT(*) AS total,
       SUM(CASE WHEN arrived_at IS NOT NULL AND (julianday(arrived_at) - julianday(start_at)) * 1440 <= 15 THEN 1 ELSE 0 END) AS ok
     FROM appointments WHERE start_at >= ? AND start_at < ? AND status IN ('CONCLUIDO','NAO_COMPARECEU')`,
    since,
    nowISO()
  );
  const onTimeRate = punct && punct.total > 0 ? punct.ok / punct.total * 100 : null;
  const outflowsLast7 = [];
  for (let d = 6; d >= 0; d--) {
    const s = new Date(startDay.getTime() - d * 864e5);
    const e = new Date(s.getTime() + 864e5);
    const q = db.getFirstSync(
      "SELECT COUNT(*) AS q FROM movements WHERE type = 'SAIDA' AND created_at >= ? AND created_at < ?",
      s.toISOString(),
      e.toISOString()
    )?.q ?? 0;
    outflowsLast7.push({ day: ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "S\xE1b"][s.getDay()], qty: q });
  }
  return {
    skuCount: mats.length,
    stockValue: mats.reduce((s, m) => s + m.quantity * m.unit_cost, 0),
    lowStock: mats.filter((m) => m.quantity <= m.min_stock).sort((a, b) => a.quantity / (a.min_stock || 1) - b.quantity / (b.min_stock || 1)),
    zeroStock: mats.filter((m) => m.quantity <= 0).length,
    movementsToday,
    pendingRequisitions: reqCount("PENDENTE"),
    approvedRequisitions: reqCount("APROVADA"),
    appointmentsToday,
    dockOccupancy,
    lastAccuracy,
    onTimeRate,
    outflowsLast7
  };
}
function fmtNum(n) {
  const r = Math.round(n * 100) / 100;
  return r.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

// ../src/db/seed.ts
var STREETS = ["A", "B", "C", "D"];
var MATERIALS = [
  ["EPI-001", "Luva de vaqueta", "EPI", "PR", 30, 120, 18.9, "7891000100011"],
  ["EPI-002", "\xD3culos de prote\xE7\xE3o incolor", "EPI", "UN", 20, 80, 9.5, "7891000100028"],
  ["EPI-003", "Protetor auricular plug", "EPI", "PR", 50, 300, 1.8, "7891000100035"],
  ["EPI-004", "Capacete aba frontal branco", "EPI", "UN", 10, 40, 32, "7891000100042"],
  ["EPI-005", "Botina de seguran\xE7a n\xBA 42", "EPI", "PR", 8, 30, 89.9, "7891000100059"],
  ["ELE-001", "Cabo flex\xEDvel 2,5 mm\xB2 azul", "El\xE9trico", "RL", 5, 20, 189, "7891000200014"],
  ["ELE-002", "Disjuntor DIN 20A", "El\xE9trico", "UN", 15, 60, 14.7, "7891000200021"],
  ["ELE-003", "L\xE2mpada LED tubular 18W", "El\xE9trico", "UN", 24, 100, 12.4, "7891000200038"],
  ["ELE-004", "Fita isolante 19 mm x 20 m", "El\xE9trico", "UN", 20, 80, 6.2, "7891000200045"],
  ["HID-001", "Tubo PVC sold\xE1vel 25 mm (6 m)", "Hidr\xE1ulico", "BR", 10, 40, 21.5, "7891000300017"],
  ["HID-002", "Joelho 90\xB0 PVC 25 mm", "Hidr\xE1ulico", "UN", 40, 150, 0.9, "7891000300024"],
  ["HID-003", 'Registro de esfera 3/4"', "Hidr\xE1ulico", "UN", 6, 25, 38, "7891000300031"],
  ["MEC-001", "Parafuso sextavado M10 x 50", "Fixa\xE7\xE3o", "CX", 4, 20, 45, "7891000400010"],
  ["MEC-002", "Porca sextavada M10", "Fixa\xE7\xE3o", "CX", 4, 20, 22, "7891000400027"],
  ["MEC-003", "Rolamento 6205 2RS", "Mec\xE2nico", "UN", 6, 24, 27.3, "7891000400034"],
  ["MEC-004", "Graxa de l\xEDtio 1 kg", "Lubrificante", "KG", 5, 20, 34.9, "7891000400041"],
  ["EMB-001", "Caixa de papel\xE3o 40x30x30", "Embalagem", "UN", 100, 500, 3.6, "7891000500013"],
  ["EMB-002", "Fita adesiva transparente 48 mm", "Embalagem", "UN", 36, 150, 5.1, "7891000500020"],
  ["EMB-003", "Filme stretch 50 cm", "Embalagem", "RL", 10, 40, 42, "7891000500037"],
  ["EMB-004", "Palete PBR madeira", "Embalagem", "UN", 20, 80, 55, "7891000500044"],
  ["LIM-001", "Pano de limpeza (estopa) 1 kg", "Limpeza", "KG", 10, 40, 11, "7891000600016"],
  ["LIM-002", "Detergente desengraxante 5 L", "Limpeza", "GL", 4, 16, 49, "7891000600023"],
  ["ESC-001", "Papel A4 75 g (resma)", "Escrit\xF3rio", "RM", 10, 50, 27.9, "7891000700019"],
  ["ESC-002", "Etiqueta t\xE9rmica 100x150 mm", "Escrit\xF3rio", "RL", 6, 30, 31.5, "7891000700026"]
];
var INITIAL = {
  "EPI-001": 80,
  "EPI-002": 25,
  "EPI-003": 200,
  "EPI-004": 12,
  "EPI-005": 10,
  "ELE-001": 6,
  "ELE-002": 40,
  "ELE-003": 30,
  "ELE-004": 50,
  "HID-001": 30,
  "HID-002": 120,
  "HID-003": 8,
  "MEC-001": 12,
  "MEC-002": 10,
  "MEC-003": 9,
  "MEC-004": 8,
  "EMB-001": 380,
  "EMB-002": 90,
  "EMB-003": 22,
  "EMB-004": 45,
  "LIM-001": 20,
  "LIM-002": 6,
  "ESC-001": 18,
  "ESC-002": 12
};
var SUPPLIERS = [
  "Distribuidora Paran\xE1 EPI",
  "EletroSul Materiais",
  "Hidro Center Atacado",
  "Rolamentos Brasil Ltda",
  "Embalagens Litoral",
  "Papelaria Comercial Andrade"
];
var CUSTOMERS = ["Obra Residencial Vila Nova", "Filial Campinas", "Cliente Metal\xFArgica Souza", "Filial Joinville"];
var CARRIERS = ["Translog R\xE1pido", "Expresso Serra Azul", "Frota pr\xF3pria", "Rodo Cargas Sul"];
var PLATES = ["RTA4B21", "QWE2C33", "BRA2E19", "MKP7H45", "FGT1J08", "LOP3K77"];
var DRIVERS = ["Jo\xE3o Pereira", "Marcos Lima", "Ana Ribeiro", "Carlos Souza", "Paulo Mendes"];
function daysAgo(d, h = 9, m = 0) {
  const x = /* @__PURE__ */ new Date();
  x.setDate(x.getDate() - d);
  x.setHours(h, m, 0, 0);
  return x;
}
function rnd(seed) {
  seed.v = (seed.v * 1664525 + 1013904223) % 4294967296;
  return seed.v / 4294967296;
}
function isSeeded() {
  return getSetting("seeded") === "1";
}
function seedDatabase(force = false) {
  if (!force && isSeeded()) return;
  if (force) wipeAll();
  const rng = { v: 42 };
  const locByCode = {};
  for (const s of STREETS)
    for (let p = 1; p <= 3; p++)
      for (let pos = 1; pos <= 3; pos++) {
        const id = saveLocation({ street: s, shelf: String(p), position: String(pos), description: null });
        locByCode[`${s}-0${p}-0${pos}`] = id;
      }
  const codes = Object.keys(locByCode);
  const catStreet = {
    EPI: "A",
    El\u00E9trico: "B",
    Hidr\u00E1ulico: "C",
    Fixa\u00E7\u00E3o: "C",
    Mec\u00E2nico: "C",
    Lubrificante: "C",
    Embalagem: "D",
    Limpeza: "A",
    Escrit\u00F3rio: "A"
  };
  const matId = {};
  const matLoc = {};
  const counter = {};
  for (const [sku, name, category, unit, min, max, cost, ean] of MATERIALS) {
    const st = catStreet[category] ?? "A";
    counter[st] = (counter[st] ?? 0) + 1;
    const n = counter[st] - 1;
    const code = `${st}-0${Math.floor(n / 3) % 3 + 1}-0${n % 3 + 1}`;
    const locationId = locByCode[code];
    matLoc[sku] = locationId;
    matId[sku] = saveMaterial({
      sku,
      name,
      category,
      unit,
      barcode: ean,
      default_location_id: locationId,
      min_stock: min,
      max_stock: max,
      unit_cost: cost,
      description: null
    });
  }
  for (const sku of Object.keys(INITIAL)) {
    registerMovement({
      material_id: matId[sku],
      type: "ENTRADA",
      quantity: INITIAL[sku],
      to_location_id: matLoc[sku],
      reason: "Saldo inicial",
      document: "IMPLANTA\xC7\xC3O",
      created_at: daysAgo(20, 8).toISOString(),
      user_name: "Sistema"
    });
  }
  const doca1 = saveDock({ name: "Doca 01", type: "RECEBIMENTO", open_time: "07:00", close_time: "17:00", slot_minutes: 60, active: 1 });
  const doca2 = saveDock({ name: "Doca 02", type: "MISTA", open_time: "07:00", close_time: "18:00", slot_minutes: 60, active: 1 });
  const doca3 = saveDock({ name: "Doca 03", type: "EXPEDICAO", open_time: "08:00", close_time: "18:00", slot_minutes: 30, active: 1 });
  const skus = Object.keys(matId);
  const users = ["Rafael (almox.)", "Juliana (almox.)"];
  for (let d = 14; d >= 0; d--) {
    const n = 3 + Math.floor(rnd(rng) * 5);
    for (let i = 0; i < n; i++) {
      const sku = skus[Math.floor(rnd(rng) * skus.length)];
      const when = daysAgo(d, 8 + Math.floor(rnd(rng) * 9), Math.floor(rnd(rng) * 60));
      if (when.getTime() > Date.now()) continue;
      const kind = rnd(rng);
      try {
        if (kind < 0.7) {
          const q = Math.max(1, Math.round(INITIAL[sku] * (0.03 + rnd(rng) * 0.08)));
          registerMovement({
            material_id: matId[sku],
            type: "SAIDA",
            quantity: q,
            from_location_id: matLoc[sku],
            reason: ["Manuten\xE7\xE3o", "Produ\xE7\xE3o", "Expedi\xE7\xE3o", "Obra"][Math.floor(rnd(rng) * 4)],
            created_at: when.toISOString(),
            user_name: users[i % 2]
          });
        } else if (kind < 0.9) {
          const q = Math.max(1, Math.round(INITIAL[sku] * (0.1 + rnd(rng) * 0.2)));
          registerMovement({
            material_id: matId[sku],
            type: "ENTRADA",
            quantity: q,
            to_location_id: matLoc[sku],
            reason: "Compra",
            document: `NF ${10200 + Math.floor(rnd(rng) * 800)}`,
            created_at: when.toISOString(),
            user_name: users[i % 2]
          });
        } else {
          const to = locByCode[codes[Math.floor(rnd(rng) * codes.length)]];
          registerMovement({
            material_id: matId[sku],
            type: "TRANSFERENCIA",
            quantity: 1 + Math.floor(rnd(rng) * 3),
            from_location_id: matLoc[sku],
            to_location_id: to,
            reason: "Reorganiza\xE7\xE3o",
            created_at: when.toISOString(),
            user_name: users[i % 2]
          });
        }
      } catch {
      }
    }
  }
  const forceLow = [["EPI-005", 7], ["ELE-001", 4], ["MEC-003", 5], ["LIM-002", 4], ["ESC-002", 7]];
  for (const [sku, q] of forceLow) {
    try {
      registerMovement({
        material_id: matId[sku],
        type: "SAIDA",
        quantity: q,
        from_location_id: matLoc[sku],
        reason: "Manuten\xE7\xE3o corretiva",
        created_at: daysAgo(0, 8, 15).toISOString(),
        user_name: users[0]
      });
    } catch {
    }
  }
  const countId = openCount("Invent\xE1rio c\xEDclico rua A", { street: "A" });
  db.runSync("UPDATE inventory_counts SET created_at = ? WHERE id = ?", daysAgo(5, 14).toISOString(), countId);
  getCountItems(countId).forEach((it, idx) => {
    const diff = idx === 1 ? -2 : idx === 4 ? 1 : 0;
    setCounted(it.id, Math.max(0, it.expected + diff));
  });
  finishCount(countId);
  db.runSync("UPDATE inventory_counts SET finished_at = ? WHERE id = ?", daysAgo(5, 16).toISOString(), countId);
  openCount("Invent\xE1rio c\xEDclico rua C", { street: "C" });
  const r1 = createRequisition({
    requester: "Eduardo Martins",
    department: "Manuten\xE7\xE3o",
    priority: "URGENTE",
    notes: "Troca de rolamentos da esteira 2",
    items: [{ material_id: matId["MEC-003"], qty: 4 }, { material_id: matId["MEC-004"], qty: 1 }]
  });
  void r1;
  createRequisition({
    requester: "Fernanda Alves",
    department: "Produ\xE7\xE3o",
    priority: "NORMAL",
    items: [{ material_id: matId["EPI-001"], qty: 10 }, { material_id: matId["EPI-003"], qty: 20 }]
  });
  const r3 = createRequisition({
    requester: "Lucas Prado",
    department: "Expedi\xE7\xE3o",
    priority: "ALTA",
    items: [{ material_id: matId["EMB-001"], qty: 50 }, { material_id: matId["EMB-002"], qty: 12 }, { material_id: matId["EMB-003"], qty: 2 }]
  });
  setRequisitionStatus(r3, "APROVADA");
  const r4 = createRequisition({
    requester: "Beatriz Costa",
    department: "Administrativo",
    priority: "BAIXA",
    items: [{ material_id: matId["ESC-001"], qty: 3 }],
    created_at: daysAgo(3, 10).toISOString()
  });
  setRequisitionStatus(r4, "APROVADA");
  fulfillRequisition(r4);
  const r5 = createRequisition({
    requester: "Eduardo Martins",
    department: "Manuten\xE7\xE3o",
    priority: "NORMAL",
    items: [{ material_id: matId["ELE-002"], qty: 200 }],
    created_at: daysAgo(2, 11).toISOString()
  });
  setRequisitionStatus(r5, "REJEITADA");
  for (let d = -7; d <= 7; d++) {
    const day2 = daysAgo(-d, 0);
    if (day2.getDay() === 0) continue;
    const plan2 = [
      [doca1, "RECEBIMENTO", 8],
      [doca1, "RECEBIMENTO", 10],
      [doca2, "RECEBIMENTO", 13],
      [doca2, "EXPEDICAO", 9],
      [doca3, "EXPEDICAO", 14],
      [doca3, "EXPEDICAO", 16]
    ];
    plan2.forEach(([dock, type, hour], i) => {
      if (rnd(rng) < 0.25 && d !== 0) return;
      const s = daysAgo(-d, hour, 0);
      const dur = dock === doca3 ? 30 * (1 + Math.floor(rnd(rng) * 2)) : 60;
      const e = new Date(s.getTime() + dur * 6e4);
      const partner = type === "RECEBIMENTO" ? SUPPLIERS[(i + d + 14) % SUPPLIERS.length] : CUSTOMERS[(i + d + 14) % CUSTOMERS.length];
      const id = saveAppointment({
        type,
        dock_id: dock,
        partner,
        carrier: CARRIERS[Math.floor(rnd(rng) * CARRIERS.length)],
        vehicle_plate: PLATES[Math.floor(rnd(rng) * PLATES.length)],
        driver: DRIVERS[Math.floor(rnd(rng) * DRIVERS.length)],
        document: type === "RECEBIMENTO" ? `NF ${11e3 + Math.floor(rnd(rng) * 900)}` : `PED ${5e3 + Math.floor(rnd(rng) * 500)}`,
        volumes: 5 + Math.floor(rnd(rng) * 40),
        start_at: s.toISOString(),
        end_at: e.toISOString(),
        notes: null
      });
      const isPast = e.getTime() < Date.now();
      if (isPast) {
        const r = rnd(rng);
        if (r < 0.08) setAppointmentStatus(id, "NAO_COMPARECEU");
        else {
          const delay = r < 0.25 ? 20 + Math.floor(rnd(rng) * 40) : Math.floor(rnd(rng) * 12) - 5;
          setAppointmentStatus(id, "CHEGOU", new Date(s.getTime() + delay * 6e4).toISOString());
          setAppointmentStatus(id, "CONCLUIDO", new Date(e.getTime() + delay * 6e4).toISOString());
        }
      } else if (s.getTime() < Date.now()) {
        setAppointmentStatus(id, "EM_DOCA", new Date(s.getTime() + 5 * 6e4).toISOString());
      }
    });
  }
  db.execSync("DELETE FROM sync_outbox");
  setSetting("seeded", "1");
  if (!getSetting("user_name")) setSetting("user_name", "Almoxarife");
}

// schema.js
function setup(demo) {
  migrate();
  tx(() => {
    exec(`
 CREATE TABLE users(login TEXT PRIMARY KEY, role TEXT, pass TEXT, enabled INTEGER DEFAULT 1);
 CREATE TABLE journal(seq INTEGER PRIMARY KEY, token TEXT UNIQUE, actor TEXT, action TEXT, detail TEXT, stamp TEXT);
 CREATE TABLE vendors(name TEXT PRIMARY KEY, contact TEXT);
 CREATE TABLE lots(id TEXT PRIMARY KEY, mat TEXT REFERENCES materials, loc TEXT REFERENCES locations, batch TEXT, expiry TEXT, entered TEXT, qty REAL);
 CREATE INDEX lot_search ON lots(mat,loc,qty);
 CREATE TABLE flow(seq INTEGER PRIMARY KEY, mid TEXT REFERENCES movements, batch TEXT, expiry TEXT, qty REAL);
 CREATE TABLE receipts(id TEXT PRIMARY KEY, vendor TEXT, doc TEXT, appt TEXT, mat TEXT, loc TEXT, batch TEXT, expiry TEXT, expected REAL, actual REAL, damaged REAL, pending REAL, note TEXT, photo TEXT, stamp TEXT, UNIQUE(vendor,doc,mat,batch));
 CREATE TABLE holds(item TEXT PRIMARY KEY REFERENCES requisition_items, qty REAL);
 CREATE TABLE issues(id TEXT PRIMARY KEY, kind TEXT, mat TEXT, loc TEXT, qty REAL, remaining REAL, worker TEXT, badge TEXT, dept TEXT, os TEXT, equipment TEXT, reason TEXT, signed TEXT, due TEXT, ca TEXT, size TEXT, stamp TEXT, actor TEXT, condition TEXT);
 CREATE TABLE portions(issue TEXT, batch TEXT, expiry TEXT, entered TEXT, remaining REAL);
 CREATE TABLE counted_by(item TEXT PRIMARY KEY, actor TEXT, value REAL, verified INTEGER);
 CREATE TABLE planning(mat TEXT PRIMARY KEY, lead INTEGER, safety REAL, ordered REAL, rotation TEXT, expiryRequired INTEGER);
 CREATE TABLE docktime(id TEXT PRIMARY KEY, started TEXT);
 CREATE TABLE owners(req TEXT PRIMARY KEY, actor TEXT);
 CREATE INDEX inventory_pos ON inventory_count_items(material_id,location_id,count_id);
 CREATE TRIGGER recount AFTER UPDATE OF counted ON inventory_count_items WHEN NEW.counted IS NULL BEGIN DELETE FROM counted_by WHERE item=NEW.id; END;
 `);
    setSetting("demo", demo ? "1" : "0");
    if (demo) {
      seedDatabase(true);
      exec(`INSERT INTO lots SELECT lower(hex(randomblob(16))),material_id,location_id,'INICIAL','',updated_at,quantity FROM stock_balances WHERE quantity>0;
 INSERT OR IGNORE INTO vendors SELECT DISTINCT partner,'' FROM appointments WHERE type='RECEBIMENTO';
 INSERT INTO holds SELECT i.id,0 FROM requisition_items i JOIN requisitions r ON r.id=i.requisition_id WHERE r.status='APROVADA';`);
    }
    setSetting("instance", crypto.randomUUID());
  });
}

// operations.js
var roles = ["Administrador", "Supervisor", "Almoxarife", "Conferente", "Solicitante"];
var [A, S, M, C, P] = roles;
var permissions = {
  user: [A],
  disable: [A],
  location: [A, S, M],
  material: [A, S, M],
  plan: [A, S],
  vendor: [A, S, C, M],
  dock: [A, S],
  schedule: [A, S, C, M],
  stage: [A, S, C, M],
  receive: [A, S, M, C],
  resolve: [A, S],
  transfer: [A, S, M],
  issue: [A, S, M],
  giveback: [A, S, M],
  request: roles,
  approve: [A, S],
  cancel: [A, S],
  reserve: [A, S, M],
  serve: [A, S, M],
  start: [A, S, M, C],
  count: [A, S, M, C],
  finish: [A, S],
  adjust: [A, S]
};
var actions = (role) => Object.keys(permissions).filter((k) => permissions[k].includes(role));
function check(test, msg = "Dados inv\xE1lidos ou incompletos.") {
  if (!test) throw new BusinessError(msg);
}
function str(v, optional = false, max = 160) {
  check(typeof v === "string" && v.trim().length <= max && (optional || v.trim()));
  return v.trim();
}
var opt = (v) => str(v ?? "", true);
var pick = (v, list) => {
  check(list.includes(v));
  return v;
};
var rnd2 = (n) => Math.round(n * 1e3) / 1e3;
function number(v, zero = false, integer = false) {
  check(
    (typeof v === "number" || typeof v === "string") && /^\d{1,8}([.,]\d{1,3})?$/.test(String(v)),
    "Use n\xFAmeros positivos com at\xE9 tr\xEAs casas decimais."
  );
  const x = Number(String(v).replace(",", "."));
  check(zero || x > 0, "Informe quantidade maior que zero.");
  check(!integer || Number.isInteger(x), "A unidade exige quantidade inteira.");
  return x;
}
var qty = (unit, n, zero = false) => number(n, zero, !["KG", "L", "M"].includes(unit));
var day = () => new Date(Date.now() - 108e5).toISOString().slice(0, 10);
function date(v) {
  check(
    typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v,
    "Data inv\xE1lida."
  );
  return v;
}
var material = (id) => {
  const m = getMaterial(str(id));
  check(m, "Material n\xE3o encontrado.");
  return m;
};
var location = (id) => {
  check(one("SELECT 1 FROM locations WHERE id=?", str(id)), "Selecione o endere\xE7o.");
  return id;
};
var plan = (id) => one("SELECT * FROM planning WHERE mat=?", id) || { rotation: "FIFO", expiryRequired: 0 };
var held = (mat, skip = "") => one(
  "SELECT COALESCE(sum(h.qty),0) q FROM holds h JOIN requisition_items i ON i.id=h.item WHERE i.material_id=? AND i.id<>?",
  mat,
  skip
).q;
var usable = (mat) => one("SELECT COALESCE(sum(qty),0) q FROM lots WHERE mat=? AND (expiry='' OR expiry>=?)", mat, day()).q;
function deposit(mat, loc, batch, expiry, q, entered = nowISO()) {
  if (q > 0)
    run("INSERT INTO lots VALUES(?,?,?,?,?,?,?)", crypto.randomUUID(), mat, loc, batch, expiry, entered, q);
}
function move(mat, loc, q, doc, reason, from = null, req = null, type = from ? "SAIDA" : "ENTRADA") {
  registerMovement({
    material_id: mat,
    type,
    quantity: q,
    from_location_id: from,
    to_location_id: loc,
    reason,
    document: doc,
    requisition_id: req
  });
  run("UPDATE stock_balances SET quantity=round(quantity,3) WHERE material_id=?", mat);
  return one("SELECT id FROM movements ORDER BY rowid DESC LIMIT 1").id;
}
function trace(mid, batch, expiry, q) {
  run("INSERT INTO flow(mid,batch,expiry,qty) VALUES(?,?,?,?)", mid, batch, expiry, q);
}
function take(m, loc, q, doc, reason, { to, req, item, issue } = {}) {
  check(
    to || rnd2(usable(m.id) - held(m.id, item)) >= q,
    "Quantidade indispon\xEDvel. Confira reservas e vencimentos."
  );
  const order = plan(m.id).rotation === "FEFO" ? "coalesce(nullif(expiry,''),'9999-12-31')," : "";
  const rows = all(
    "SELECT * FROM lots WHERE mat=? AND qty>0 AND (expiry='' OR expiry>=?) ORDER BY " + order + "entered,rowid",
    m.id,
    day()
  );
  const list = rows.filter((x) => x.loc === loc);
  check(rnd2(list.reduce((a, b) => a + b.qty, 0)) >= q, "Saldo v\xE1lido insuficiente no endere\xE7o.");
  if (!to) {
    const recommended = rows[0];
    check(
      recommended?.loc === loc,
      "Retire primeiro em " + one("SELECT code FROM locations WHERE id=?", recommended.loc).code + " \xB7 lote " + recommended.batch
    );
    let first = 0;
    for (const row of rows) {
      if (row.loc !== loc) break;
      first += row.qty;
    }
    check(
      q <= rnd2(first),
      "Confirme primeiro " + rnd2(first) + " neste endere\xE7o para respeitar a ordem dos lotes."
    );
  }
  const mid = move(m.id, to || null, q, doc, reason, loc, req, to ? "TRANSFERENCIA" : "SAIDA");
  for (const x of list) {
    if (!q) break;
    const n = Math.min(q, x.qty);
    run("UPDATE lots SET qty=round(qty-?,3) WHERE id=?", n, x.id);
    if (to) deposit(m.id, to, x.batch, x.expiry, n, x.entered);
    if (issue) run("INSERT INTO portions VALUES(?,?,?,?,?)", issue, x.batch, x.expiry, x.entered, n);
    trace(mid, x.batch, x.expiry, n);
    q = rnd2(q - n);
  }
}
function reserve(id) {
  for (const it of getRequisitionItems(id)) {
    const free = rnd2(usable(it.material_id) - held(it.material_id, it.id));
    run(
      "INSERT OR REPLACE INTO holds VALUES(?,?)",
      it.id,
      Math.max(0, Math.min(free, rnd2(it.qty_requested - it.qty_served)))
    );
  }
}
function adjustLot(mat, loc, batch, expiry, counted, doc, reason) {
  const rows = all(
    "SELECT * FROM lots WHERE mat=? AND loc=? AND batch=? AND expiry=? AND qty>0 ORDER BY entered",
    mat,
    loc,
    batch,
    expiry
  );
  const delta = rnd2(counted - rows.reduce((a, b) => a + b.qty, 0));
  check(delta !== 0, "Sem diferen\xE7a de saldo.");
  const before = one("SELECT quantity FROM stock_balances WHERE material_id=? AND location_id=?", mat, loc)?.quantity || 0;
  if (delta > 0) deposit(mat, loc, batch, expiry, delta);
  else {
    let remove = -delta;
    for (const x of rows) {
      const n = Math.min(x.qty, remove);
      run("UPDATE lots SET qty=round(qty-?,3) WHERE id=?", n, x.id);
      remove = rnd2(remove - n);
      if (!remove) break;
    }
  }
  check(rnd2(usable(mat) - held(mat)) >= 0, "Resolva as reservas antes do ajuste.");
  trace(move(mat, loc, rnd2(before + delta), doc, reason, null, null, "AJUSTE"), batch, expiry, delta);
}
function operate(a, p, user, addUser2) {
  const u = user.login;
  setSetting("user_name", u);
  const id = () => str(p.id);
  const newId = crypto.randomUUID();
  switch (a) {
    case "user":
      addUser2(str(p.login).toLowerCase(), pick(p.role, roles), p.password);
      break;
    case "disable":
      check(id() !== u, "N\xE3o \xE9 poss\xEDvel desativar sua pr\xF3pria conta.");
      check(run("UPDATE users SET enabled=0 WHERE login=? AND enabled=1", id()).changes);
      break;
    case "location":
      saveLocation({
        street: str(p.street).toUpperCase(),
        shelf: str(p.shelf),
        position: str(p.position),
        description: opt(p.note)
      });
      break;
    case "material": {
      const unit = pick(p.unit, ["UN", "PC", "PR", "KG", "M", "L", "RL", "CX", "BR", "GL", "RM", "PCT"]);
      const mat = saveMaterial({
        name: str(p.name),
        sku: str(p.sku),
        barcode: opt(p.barcode),
        description: null,
        category: str(p.category),
        unit,
        min_stock: qty(unit, p.min, true),
        max_stock: qty(unit, p.max, true),
        unit_cost: number(p.cost, true),
        default_location_id: location(p.loc)
      });
      run(
        "INSERT INTO planning VALUES(?,7,?,0,?,?)",
        mat,
        Number(p.min.toString().replace(",", ".")),
        p.expiryRequired ? "FEFO" : "FIFO",
        p.expiryRequired ? 1 : 0
      );
      break;
    }
    case "plan": {
      const m = material(p.mat);
      if (p.expiryRequired)
        check(
          !one("SELECT 1 FROM lots WHERE mat=? AND expiry='' AND qty>0", m.id),
          "Existem lotes sem validade."
        );
      run(
        "INSERT OR REPLACE INTO planning VALUES(?,?,?,?,?,?)",
        m.id,
        number(p.lead, true, true),
        qty(m.unit, p.safety, true),
        qty(m.unit, p.ordered, true),
        p.expiryRequired ? "FEFO" : pick(p.rotation, ["FIFO", "FEFO"]),
        p.expiryRequired ? 1 : 0
      );
      break;
    }
    case "vendor":
      run("INSERT INTO vendors VALUES(?,?)", str(p.vendor).toUpperCase(), opt(p.contact));
      break;
    case "dock": {
      const valid = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
      check(valid(p.open) && valid(p.close), "Hor\xE1rios inv\xE1lidos.");
      saveDock({
        name: str(p.name),
        type: pick(p.type, ["MISTA", "EXPEDICAO", "RECEBIMENTO"]),
        open_time: p.open,
        close_time: p.close,
        slot_minutes: number(p.slot, false, true),
        active: 1
      });
      break;
    }
    case "schedule": {
      const d = listDocks().find((x) => x.id === p.dock);
      check(d, "Selecione a doca.");
      const slots = dockSlots(d, /* @__PURE__ */ new Date(date(p.date) + "T12:00:00-03:00"));
      const slot = slots.find((x) => x.start.toTimeString().slice(0, 5) === p.time);
      check(slot && !slot.past, "Hor\xE1rio fora da grade da doca ou j\xE1 encerrado.");
      const type = pick(p.type, ["RECEBIMENTO", "EXPEDICAO"]);
      if (type === "RECEBIMENTO")
        check(one("SELECT 1 FROM vendors WHERE name=?", str(p.partner)), "Cadastre o fornecedor.");
      saveAppointment({
        dock_id: d.id,
        partner: str(p.partner),
        type,
        carrier: opt(p.carrier),
        vehicle_plate: opt(p.plate),
        driver: opt(p.driver),
        document: str(p.doc),
        volumes: number(p.volumes, false, true),
        start_at: slot.start.toISOString(),
        end_at: slot.end.toISOString(),
        notes: opt(p.note)
      });
      break;
    }
    case "stage": {
      const x = getAppointment(id());
      check(x);
      const next = {
        AGENDADO: ["CHEGOU", "CANCELADO", "NAO_COMPARECEU"],
        CHEGOU: ["EM_DOCA", "CANCELADO"],
        EM_DOCA: ["CONCLUIDO"]
      };
      check(next[x.status]?.includes(p.status), "Etapa inv\xE1lida.");
      if (p.status === "EM_DOCA") {
        check(
          !one("SELECT 1 FROM appointments WHERE dock_id=? AND status='EM_DOCA'", x.dock_id),
          "Doca ainda ocupada."
        );
        run("INSERT INTO docktime VALUES(?,?)", x.id, nowISO());
      }
      if (p.status === "CONCLUIDO" && x.type === "RECEBIMENTO")
        check(one("SELECT 1 FROM receipts WHERE appt=?", x.id), "Confira os itens antes de concluir.");
      setAppointmentStatus(x.id, p.status);
      break;
    }
    case "receive": {
      const m = material(p.mat), loc = location(p.loc), batch = str(p.batch).toUpperCase(), expiry = opt(p.expiry), doc = str(p.doc).toUpperCase(), vendor = str(p.vendor);
      check(one("SELECT 1 FROM vendors WHERE name=?", vendor), "Cadastre o fornecedor.");
      if (p.appt) {
        const x = getAppointment(str(p.appt));
        check(
          x?.status === "EM_DOCA" && x.type === "RECEBIMENTO" && x.partner === vendor && x.document.toUpperCase() === doc,
          "Confira doca, fornecedor e documento."
        );
      }
      if (expiry || plan(m.id).expiryRequired) check(date(expiry) >= day(), "Validade vencida.");
      const expected = qty(m.unit, p.expected), actual = qty(m.unit, p.actual, true), damaged = qty(m.unit, p.damaged, true);
      check(
        !one("SELECT 1 FROM lots WHERE mat=? AND batch=? AND expiry<>?", m.id, batch, expiry),
        "Validade diferente da registrada no lote."
      );
      check(damaged <= actual, "Avaria maior que a quantidade recebida.");
      if (damaged || actual !== expected) str(p.note);
      const photo = optPhoto(p.photo);
      run(
        "INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        newId,
        vendor,
        doc,
        opt(p.appt),
        m.id,
        loc,
        batch,
        expiry,
        expected,
        actual,
        damaged,
        damaged,
        opt(p.note),
        photo,
        nowISO()
      );
      const q = rnd2(actual - damaged);
      if (q) {
        deposit(m.id, loc, batch, expiry, q);
        trace(move(m.id, loc, q, doc, vendor), batch, expiry, q);
      }
      break;
    }
    case "resolve": {
      const x = one("SELECT * FROM receipts WHERE id=? AND pending>0", id());
      check(x, "Ocorr\xEAncia j\xE1 encerrada.");
      if (pick(p.result, ["Liberar", "Devolver"]) === "Liberar") {
        check(!x.expiry || x.expiry >= day(), "Lote vencido.");
        deposit(x.mat, x.loc, x.batch, x.expiry, x.pending, x.stamp);
        trace(move(x.mat, x.loc, x.pending, x.doc, str(p.reason)), x.batch, x.expiry, x.pending);
      }
      run(
        "UPDATE receipts SET pending=0,note=note||? WHERE id=?",
        " \u2022 " + p.result + " \xB7 " + str(p.reason),
        x.id
      );
      break;
    }
    case "transfer": {
      const m = material(p.mat);
      take(m, location(p.loc), qty(m.unit, p.qty), str(p.doc), str(p.reason), { to: location(p.to) });
      break;
    }
    case "issue":
    case "serve": {
      const it = a === "serve" ? one(
        "SELECT i.*,r.number,r.department FROM requisition_items i JOIN requisitions r ON r.id=i.requisition_id WHERE i.id=? AND r.status='APROVADA'",
        id()
      ) : null;
      if (a === "serve") check(it, "Pedido indispon\xEDvel.");
      const m = material(it?.material_id || p.mat), loc = location(p.loc), q = qty(m.unit, p.qty);
      const kind = it ? "Pedido" : pick(p.kind, ["Consumo", "Ferramenta", "EPI"]);
      if (kind === "Ferramenta") check(date(p.due) >= day(), "Prazo inv\xE1lido.");
      if (kind === "EPI") {
        str(p.ca);
        str(p.size);
      }
      if (it) check(q <= rnd2(it.qty_requested - it.qty_served), "Quantidade acima do pedido.");
      const doc = it ? "REQ-" + it.number : str(p.os);
      take(m, loc, q, doc, str(p.reason), { issue: newId, item: it?.id, req: it?.requisition_id });
      run(
        "INSERT INTO issues VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        newId,
        kind,
        m.id,
        loc,
        q,
        q,
        str(p.worker),
        str(p.badge),
        it?.department || str(p.dept),
        doc,
        opt(p.equipment),
        p.reason,
        signature(p.signed),
        opt(p.due),
        opt(p.ca),
        opt(p.size),
        nowISO(),
        u,
        ""
      );
      if (it) {
        run("UPDATE requisition_items SET qty_served=round(qty_served+?,3) WHERE id=?", q, it.id);
        run("UPDATE holds SET qty=max(0,round(qty-?,3)) WHERE item=?", q, it.id);
        if (getRequisitionItems(it.requisition_id).every((x) => x.qty_served >= x.qty_requested))
          setRequisitionStatus(it.requisition_id, "ATENDIDA");
      }
      break;
    }
    case "giveback": {
      const x = one("SELECT * FROM issues WHERE id=?", id());
      check(x);
      let q = qty(material(x.mat).unit, p.qty);
      check(q <= x.remaining, "Saldo a devolver insuficiente.");
      const condition = pick(p.condition, ["Apto", "Avariado"]), loc = location(p.loc);
      const mid = condition === "Apto" ? move(x.mat, loc, q, x.os, "Devolu\xE7\xE3o \xB7 " + str(p.reason)) : null;
      run(
        "UPDATE issues SET remaining=round(remaining-?,3),condition=condition||? WHERE id=?",
        q,
        " " + q + " " + condition + " " + str(p.reason),
        id()
      );
      for (const row of all(
        "SELECT rowid,* FROM portions WHERE issue=? AND remaining>0 ORDER BY rowid",
        x.id
      )) {
        const n = Math.min(q, row.remaining);
        if (mid) {
          deposit(x.mat, loc, row.batch, row.expiry, n, row.entered);
          trace(mid, row.batch, row.expiry, n);
        } else
          run(
            "INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            crypto.randomUUID(),
            "INTERNO",
            "DEV-" + newId + "-" + row.rowid,
            "",
            x.mat,
            loc,
            row.batch,
            row.expiry,
            n,
            n,
            n,
            n,
            p.reason,
            "",
            nowISO()
          );
        run("UPDATE portions SET remaining=round(remaining-?,3) WHERE rowid=?", n, row.rowid);
        q = rnd2(q - n);
        if (!q) break;
      }
      break;
    }
    case "request": {
      check(Array.isArray(p.lines) && p.lines.length && p.lines.length <= 50);
      const items = p.lines.map((x) => {
        const m = material(x.mat);
        return { material_id: m.id, qty: qty(m.unit, x.qty) };
      });
      const req = createRequisition({
        requester: u,
        department: str(p.dept),
        priority: pick(p.priority, ["NORMAL", "ALTA", "URGENTE", "BAIXA"]),
        notes: opt(p.note),
        items
      });
      run("INSERT INTO owners VALUES(?,?)", req, u);
      break;
    }
    case "cancel":
    case "approve":
    case "reserve": {
      const req = getRequisition(id());
      check(req && ["PENDENTE", "APROVADA"].includes(req.status), "Pedido encerrado.");
      if (a === "cancel") {
        setRequisitionStatus(id(), "CANCELADA");
        run(
          "DELETE FROM holds WHERE item IN (SELECT id FROM requisition_items WHERE requisition_id=?)",
          id()
        );
        break;
      }
      if (a === "approve") {
        check(req.status === "PENDENTE" && req.requester !== u, "Outro respons\xE1vel deve aprovar o pedido.");
        setRequisitionStatus(id(), "APROVADA");
      } else check(req.status === "APROVADA");
      reserve(id());
      break;
    }
    case "start":
      openCount(str(p.name), { street: opt(p.street), category: opt(p.category) });
      break;
    case "count": {
      const x = one("SELECT * FROM inventory_count_items WHERE id=?", id());
      check(x);
      const n = qty(material(x.material_id).unit, p.qty, true);
      const prior = one("SELECT * FROM counted_by WHERE item=?", id());
      check(
        str(p.addressCheck).toUpperCase() === one("SELECT code FROM locations WHERE id=?", x.location_id).code.toUpperCase(),
        "Endere\xE7o incorreto."
      );
      const m = material(x.material_id);
      check([m.sku, m.barcode].includes(str(p.skuCheck)), "SKU incorreto.");
      if (prior && prior.value !== x.expected) check(prior.actor !== u, "Outro operador deve recontar.");
      setCounted(id(), n);
      run(
        "INSERT OR REPLACE INTO counted_by VALUES(?,?,?,?)",
        id(),
        u,
        n,
        Number(n === x.expected || prior?.value === n)
      );
      break;
    }
    case "finish": {
      const items = getCountItems(id());
      check(getCount(id())?.status === "ABERTO" && items.length);
      for (const x of items) {
        check(x.counted != null, "Existem linhas pendentes.");
        if (x.counted === x.expected) continue;
        check(
          one("SELECT verified FROM counted_by WHERE item=?", x.id)?.verified,
          "A diverg\xEAncia precisa de uma recontagem independente."
        );
        const lots = all(
          "SELECT batch,expiry,sum(qty) q FROM lots WHERE mat=? AND loc=? AND qty>0 GROUP BY batch,expiry",
          x.material_id,
          x.location_id
        );
        check(lots.length === 1, "Fa\xE7a ajuste por lote e reconte este endere\xE7o.");
      }
      run("UPDATE inventory_counts SET status='FINALIZADO',finished_at=? WHERE id=?", nowISO(), id());
      for (const x of items)
        if (x.counted !== x.expected) {
          const lot = one("SELECT * FROM lots WHERE mat=? AND loc=? AND qty>0", x.material_id, x.location_id);
          adjustLot(
            x.material_id,
            x.location_id,
            lot.batch,
            lot.expiry,
            x.counted,
            "INV-" + id().slice(0, 8),
            str(p.reason)
          );
        }
      break;
    }
    case "adjust": {
      const m = material(p.mat), expiry = opt(p.expiry);
      if (expiry || plan(m.id).expiryRequired) date(expiry);
      check(
        !one(
          "SELECT 1 FROM lots WHERE mat=? AND batch=? AND expiry<>?",
          m.id,
          str(p.batch).toUpperCase(),
          expiry
        ),
        "Validade diferente da registrada no lote."
      );
      adjustLot(
        m.id,
        location(p.loc),
        str(p.batch).toUpperCase(),
        expiry,
        qty(m.unit, p.qty, true),
        str(p.doc),
        str(p.reason)
      );
      break;
    }
    default:
      check(false);
  }
  run("DELETE FROM sync_outbox");
  check(
    !one(
      `SELECT 1 FROM stock_balances b WHERE abs(b.quantity-coalesce((SELECT sum(qty) FROM lots WHERE mat=b.material_id AND loc=b.location_id),0))>0.00001 OR quantity<0 LIMIT 1`
    ),
    "Diverg\xEAncia entre saldo e lote. Opera\xE7\xE3o revertida."
  );
}
function optPhoto(v) {
  if (!v) return "";
  check(
    typeof v === "string" && v.length < 5e5 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v),
    "Foto inv\xE1lida."
  );
  return v;
}
function signature(v) {
  check(
    typeof v === "string" && v.length > 200 && v.length < 15e4 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v),
    "Assine o recebimento."
  );
  return v;
}
function state(user) {
  const role = user.role, manager = [A, S].includes(role), basic = role === P;
  const mats = listMaterials().map((m) => ({
    ...m,
    unit_cost: manager ? m.unit_cost : void 0,
    quantity: rnd2(m.quantity),
    usable: rnd2(usable(m.id)),
    held: rnd2(held(m.id)),
    ...plan(m.id)
  }));
  const requests = listRequisitions().filter((x) => !basic || x.requester === user.login).map((x) => ({
    ...x,
    items: getRequisitionItems(x.id).map((i) => ({ ...i, held: one("SELECT qty FROM holds WHERE item=?", i.id)?.qty || 0 }))
  }));
  const data = {
    user,
    actions: actions(role),
    demo: getSetting("demo") === "1",
    instance: getSetting("instance"),
    day: day(),
    mats,
    requests,
    rev: one("SELECT coalesce(max(seq),0) n FROM journal").n
  };
  if (basic) return data;
  const counts = listCounts().map((c) => ({
    ...c,
    items: c.status === "ABERTO" ? getCountItems(c.id).map((i) => {
      const b = one("SELECT * FROM counted_by WHERE item=?", i.id);
      return {
        ...i,
        expected: void 0,
        counted: void 0,
        done: i.counted != null,
        review: !!b && !b.verified,
        actor: b?.actor
      };
    }) : []
  }));
  return {
    ...data,
    counts,
    locations: listLocations(),
    lots: all("SELECT * FROM lots WHERE qty>0 ORDER BY entered,rowid"),
    vendors: all("SELECT * FROM vendors ORDER BY name"),
    docks: listDocks(),
    agenda: all(
      "SELECT a.*,d.name dock,t.started FROM appointments a JOIN docks d ON a.dock_id=d.id LEFT JOIN docktime t ON t.id=a.id ORDER BY start_at"
    ),
    receipts: all(
      "SELECT id,vendor,doc,appt,mat,loc,batch,expiry,expected,actual,damaged,pending,note,stamp,length(photo)>0 photo FROM receipts ORDER BY stamp DESC"
    ),
    issues: role === C ? [] : all(
      "SELECT id,kind,mat,loc,qty,remaining,worker,badge,dept,os,equipment,reason,due,ca,size,stamp,actor,condition FROM issues ORDER BY stamp DESC"
    ),
    moves: listMovements({ limit: 500 }),
    flow: all(
      "SELECT * FROM flow WHERE mid IN (SELECT id FROM movements ORDER BY created_at DESC LIMIT 500)"
    ),
    dashboard: manager ? dashboard() : null,
    stats: manager ? all(
      "SELECT material_id mat,sum(quantity) qty FROM movements WHERE type='SAIDA' AND created_at>=? GROUP BY material_id",
      new Date(Date.now() - 30 * 864e5).toISOString()
    ) : [],
    users: role === A ? all("SELECT login,role,enabled FROM users") : [],
    journal: manager ? all("SELECT seq,actor,action,detail,stamp FROM journal ORDER BY seq DESC LIMIT 300") : []
  };
}

// server.js
process.env.TZ = "America/Fortaleza";
process.umask(63);
await openDb();
var dir = dirname(fileURLToPath(import.meta.url));
var [mode, org, filename] = process.argv.slice(2);
var rand = () => randomBytes(24).toString("hex");
var hash = (x) => createHash("sha256").update(x).digest("hex");
var options = { N: 32768, r: 8, p: 3, maxmem: 67108864 };
async function derive(password, salt) {
  return (await promisify(scrypt)(password, salt, 32, options)).toString("hex");
}
function addUser(login, role, digest) {
  check(/^[a-z0-9._-]{3,40}$/.test(login), "Use de 3 a 40 letras simples, n\xFAmeros, ponto ou tra\xE7o.");
  run("INSERT INTO users(login,role,pass) VALUES(?,?,?)", login, role, digest);
}
if (["init", "demo"].includes(mode)) {
  if (process.env.ALMOX_PASS && (process.env.ALMOX_PASS.trim() !== process.env.ALMOX_PASS || process.env.ALMOX_PASS.length < 12 || process.env.ALMOX_PASS.length > 128))
    throw Error("Senha inicial inv\xE1lida.");
  if (existsSync2(pathFor(org))) throw Error("Empresa j\xE1 existente.");
  select(org, true);
  setup(mode === "demo");
  const pass = process.env.ALMOX_PASS || randomBytes(15).toString("base64url");
  const salt = rand();
  check(pass.length >= 12);
  addUser("admin", "Administrador", salt + ":" + await derive(pass, salt));
  console.log("Empresa", org, "\xB7 usu\xE1rio admin", process.env.ALMOX_PASS ? "" : "\xB7 senha " + pass);
  process.exit();
}
if (mode === "add-admin") {
  if (!select(org) || !filename) throw Error("Informe empresa existente e novo login.");
  const salt = rand(), pass = randomBytes(15).toString("base64url");
  addUser(filename, "Administrador", salt + ":" + await derive(pass, salt));
  run(
    "INSERT INTO journal(token,actor,action,detail,stamp) VALUES(?,?,?,?,?)",
    rand(),
    "console",
    "add-admin",
    JSON.stringify({ login: filename }),
    (/* @__PURE__ */ new Date()).toISOString()
  );
  console.log("Empresa", org, "\xB7 usu\xE1rio", filename, "\xB7 senha", pass);
  process.exit();
}
if (["backup", "restore"].includes(mode)) {
  const path = pathFor(org), pw = process.env.ALMOX_BACKUP_KEY;
  if (!filename || !pw || pw.length < 16)
    throw Error("Informe o arquivo e ALMOX_BACKUP_KEY de pelo menos 16 caracteres.");
  const key = (salt) => scryptSync(pw, salt, 32, options);
  if (mode === "backup") {
    if (!existsSync2(path)) throw Error("Base inexistente");
    const db2 = new DatabaseSync2(path), tmp = resolve2(root, rand() + ".tmp");
    try {
      db2.prepare("VACUUM INTO ?").run(tmp);
      const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(salt), iv);
      const body = Buffer.concat([c.update(readFileSync(tmp)), c.final()]);
      writeFileSync(filename, Buffer.concat([salt, iv, c.getAuthTag(), body]), { flag: "wx" });
    } finally {
      db2.close();
      if (existsSync2(tmp)) unlinkSync(tmp);
    }
  } else {
    if (existsSync2(path)) throw Error("Escolha uma empresa nova.");
    const b = readFileSync(filename), d = createDecipheriv("aes-256-gcm", key(b.subarray(0, 16)), b.subarray(16, 28));
    d.setAuthTag(b.subarray(28, 44));
    const bytes = Buffer.concat([d.update(b.subarray(44)), d.final()]);
    writeFileSync(path, bytes, { flag: "wx" });
    const db2 = new DatabaseSync2(path);
    try {
      check(
        db2.prepare("PRAGMA integrity_check").get().integrity_check === "ok" && !db2.prepare("PRAGMA foreign_key_check").get()
      );
      db2.prepare("UPDATE settings SET value=? WHERE key='instance'").run(rand());
      console.log(db2.prepare("SELECT count(*) movimentos FROM movements").get());
    } catch (e) {
      db2.close();
      unlinkSync(path);
      throw e;
    }
    db2.close();
  }
  console.log("OK", mode);
  process.exit();
}
var port = Number(process.env.PORT || 4173);
var allowed = process.env.ALMOX_ORIGIN || "http://127.0.0.1:" + port;
var sessions = /* @__PURE__ */ new Map();
var tries = /* @__PURE__ */ new Map();
var cookie = "; HttpOnly; SameSite=Strict; Path=/" + (allowed.startsWith("https:") ? "; Secure" : "");
var types = {
  "/": "text/html; charset=utf-8",
  "/app.js": "text/javascript",
  "/sw.js": "text/javascript",
  "/style.css": "text/css",
  "/app.webmanifest": "application/manifest+json",
  "/icon.svg": "image/svg+xml"
};
var age = 8 * 36e5;
setInterval(() => {
  for (const map of [sessions, tries]) for (const [key, v] of map) if (v.until < Date.now()) map.delete(key);
}, 6e4).unref();
createServer(async (req, res) => {
  const send = (code, obj) => {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify(obj));
  };
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:"
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  try {
    if (req.method === "GET" && Object.hasOwn(types, req.url)) {
      const data = readFileSync(resolve2(dir, "public", req.url === "/" ? "index.html" : req.url.slice(1)));
      res.writeHead(200, { "Content-Type": types[req.url] });
      return res.end(data);
    }
    if (req.method !== "POST" || req.url !== "/api" || req.headers.origin !== allowed || req.headers["content-type"] !== "application/json")
      return send(403, { error: "Origem n\xE3o autorizada." });
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 8e5) return send(413, { error: "Arquivo muito grande." });
      chunks.push(chunk);
    }
    const { a, p = {}, token, instance, actor } = JSON.parse(Buffer.concat(chunks).toString());
    const key = hash((req.headers.cookie || "").match(/(?:^|; )almox=([a-f0-9]{48})/)?.[1] || "");
    if (a === "login") {
      const org2 = str(p.org).toLowerCase(), login = str(p.login).toLowerCase();
      const k = org2 + "|" + login;
      for (const [name, limit] of [
        [k, 8],
        ["addr:" + req.socket.remoteAddress, 80]
      ]) {
        const x = tries.get(name) || { n: 0, until: Date.now() + 6e4 };
        if (x.until <= Date.now()) {
          x.n = 0;
          x.until = Date.now() + 6e4;
        }
        tries.set(name, x);
        if (++x.n > limit) return send(429, { error: "Aguarde um minuto antes de tentar de novo." });
      }
      const user2 = /^[a-z0-9][a-z0-9_-]{1,35}$/.test(org2) && select(org2) && one("SELECT * FROM users WHERE login=? AND enabled=1", login);
      const [salt, expected] = (user2?.pass || rand() + ":" + "0".repeat(64)).split(":");
      const digest2 = await derive(str(p.password, false, 128), salt);
      if (!timingSafeEqual(Buffer.from(digest2), Buffer.from(expected)) || !user2)
        return send(401, { error: "Empresa, usu\xE1rio ou senha inv\xE1lidos." });
      tries.delete(k);
      sessions.delete(key);
      const sid = rand();
      sessions.set(hash(sid), { org: org2, login, until: Date.now() + age });
      res.setHeader("Set-Cookie", "almox=" + sid + cookie);
      return send(200, { ok: true });
    }
    if (a === "logout") {
      sessions.delete(key);
      res.setHeader("Set-Cookie", "almox=; Max-Age=0" + cookie);
      return send(200, { ok: true });
    }
    let digest;
    const s = sessions.get(key);
    if (!s || s.until < Date.now()) return send(401, { error: "Entre novamente." });
    if (a === "user") {
      select(s.org);
      if (!one("SELECT 1 FROM users WHERE login=? AND role='Administrador' AND enabled=1", s.login))
        return send(403, { error: "Acesso negado." });
      const pass = str(p.password, false, 128);
      check(pass.length >= 12, "Use pelo menos 12 caracteres.");
      const salt = rand();
      digest = salt + ":" + await derive(pass, salt);
    }
    select(s.org);
    const user = one("SELECT login,role FROM users WHERE login=? AND enabled=1", s.login);
    if (!user || !sessions.has(key)) return send(401, { error: "Sess\xE3o encerrada." });
    if (a === "state") return send(200, { ...state(user), org: s.org });
    if (actor !== user.login) return send(401, { error: "Conta alterada. Entre novamente." });
    if (a === "proof" && ["Administrador", "Supervisor", "Almoxarife", "Conferente"].includes(user.role)) {
      if (p.kind === "photo") return send(200, one("SELECT photo image FROM receipts WHERE id=?", str(p.id)));
      if (user.role !== "Conferente")
        return send(200, one("SELECT signed image FROM issues WHERE id=?", str(p.id)));
    }
    if (!actions(user.role).includes(a)) return send(403, { error: "Perfil sem permiss\xE3o." });
    check(instance === getSetting("instance"), "Base alterada. Confira a empresa.");
    check(typeof token === "string" && /^[a-z0-9-]{20,64}$/i.test(token));
    const keyOp = hash(s.login + ":" + token);
    tx(() => {
      if (one("SELECT 1 FROM journal WHERE token=?", keyOp)) return;
      operate(a, p, user, (login, role) => addUser(login, role, digest));
      const detail = { ...p };
      for (const fld of ["password", "photo", "signed"]) delete detail[fld];
      run(
        "INSERT INTO journal(token,actor,action,detail,stamp) VALUES(?,?,?,?,?)",
        keyOp,
        user.login,
        a,
        JSON.stringify(detail),
        (/* @__PURE__ */ new Date()).toISOString()
      );
    });
    return send(200, { ok: true });
  } catch (e) {
    if (e instanceof BusinessError) return send(409, { error: e.message });
    if (e.message?.includes("UNIQUE constraint"))
      return send(409, { error: "Registro duplicado. Confira cadastro, documento e lote." });
    console.error(e.name, e.code || "formato");
    return send(400, { error: "N\xE3o foi poss\xEDvel processar. Revise os campos." });
  }
}).listen(port, process.env.HOST || "127.0.0.1", () => console.log("Almox Central", allowed));
