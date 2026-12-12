import { db, getSetting, nowISO, track, uuid } from './database';
import type {
  Appointment,
  AppointmentStatus,
  AppointmentView,
  Dock,
  InventoryCount,
  InventoryCountItemView,
  Location,
  Material,
  MaterialWithStock,
  MovementType,
  MovementView,
  Priority,
  Requisition,
  RequisitionItemView,
  RequisitionStatus,
  StockBalance,
} from './types';

export class BusinessError extends Error {}

export function currentUser(): string {
  return getSetting('user_name', 'Almoxarife');
}

// ---------------------------------------------------------------- Endereços

export function listLocations(): Location[] {
  return db.getAllSync<Location>('SELECT * FROM locations ORDER BY code');
}

export function locationCode(street: string, shelf: string, position: string): string {
  return `${street.trim().toUpperCase()}-${shelf.trim().padStart(2, '0')}-${position.trim().padStart(2, '0')}`;
}

export function saveLocation(input: Omit<Location, 'id' | 'code'> & { id?: string }): string {
  const code = locationCode(input.street, input.shelf, input.position);
  const dup = db.getFirstSync<{ id: string }>('SELECT id FROM locations WHERE code = ?', code);
  if (dup && dup.id !== input.id) throw new BusinessError(`Endereço ${code} já existe.`);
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
    input.description,
  );
  track('locations', id);
  return id;
}

// ---------------------------------------------------------------- Materiais

const MATERIAL_SELECT = `
  SELECT m.*, COALESCE((SELECT SUM(quantity) FROM stock_balances sb WHERE sb.material_id = m.id), 0) AS quantity,
         l.code AS location_code
  FROM materials m LEFT JOIN locations l ON l.id = m.default_location_id
  WHERE m.deleted = 0`;

export function listMaterials(search = '', onlyLow = false): MaterialWithStock[] {
  const q = `%${search.trim()}%`;
  const rows = db.getAllSync<MaterialWithStock>(
    `${MATERIAL_SELECT} AND (m.name LIKE ? OR m.sku LIKE ? OR IFNULL(m.barcode,'') LIKE ? OR IFNULL(m.category,'') LIKE ?)
     ORDER BY m.name`,
    q,
    q,
    q,
    q,
  );
  return onlyLow ? rows.filter((r) => r.quantity <= r.min_stock) : rows;
}

export function getMaterial(id: string): MaterialWithStock | null {
  return db.getFirstSync<MaterialWithStock>(`${MATERIAL_SELECT} AND m.id = ?`, id);
}

export function findMaterialByCode(code: string): MaterialWithStock | null {
  const c = code.trim();
  return db.getFirstSync<MaterialWithStock>(
    `${MATERIAL_SELECT} AND (m.barcode = ? OR UPPER(m.sku) = UPPER(?)) LIMIT 1`,
    c,
    c,
  );
}

export function listCategories(): string[] {
  return db
    .getAllSync<{ category: string }>(
      "SELECT DISTINCT category FROM materials WHERE deleted = 0 AND category IS NOT NULL AND category <> '' ORDER BY category",
    )
    .map((r) => r.category);
}

export type MaterialInput = Pick<
  Material,
  'sku' | 'name' | 'description' | 'category' | 'unit' | 'barcode' | 'default_location_id' | 'min_stock' | 'max_stock' | 'unit_cost'
> & { id?: string };

export function saveMaterial(input: MaterialInput): string {
  const sku = input.sku.trim().toUpperCase();
  if (!sku) throw new BusinessError('Informe o SKU.');
  if (!input.name.trim()) throw new BusinessError('Informe a descrição do material.');
  if (input.min_stock < 0) throw new BusinessError('Estoque mínimo não pode ser negativo.');
  if (input.max_stock != null && input.max_stock < input.min_stock)
    throw new BusinessError('Estoque máximo deve ser maior ou igual ao mínimo.');
  if (![input.min_stock, input.max_stock ?? 0, input.unit_cost].every(Number.isFinite) || input.unit_cost < 0)
    throw new BusinessError('Informe limites e custo válidos e não negativos.');
  if (db.getFirstSync(
    `SELECT 1 FROM materials WHERE deleted = 0 AND id <> ? AND
      (UPPER(barcode) = ? OR UPPER(sku) = UPPER(?))`,
    input.id ?? '', sku, input.barcode?.trim() ?? '',
  )) throw new BusinessError('SKU e código de barras não podem identificar materiais diferentes.');
  if (input.id && getMaterial(input.id)?.unit !== input.unit.trim().toUpperCase() &&
      db.getFirstSync('SELECT 1 FROM movements WHERE material_id = ? LIMIT 1', input.id))
    throw new BusinessError('Unidade com movimentações registradas. Crie outro SKU para mudar a unidade.');
  const dup = db.getFirstSync<{ id: string }>('SELECT id FROM materials WHERE sku = ?', sku);
  if (dup && dup.id !== input.id) throw new BusinessError(`SKU ${sku} já cadastrado.`);
  if (input.barcode) {
    const dupBc = db.getFirstSync<{ id: string }>(
      'SELECT id FROM materials WHERE barcode = ? AND deleted = 0',
      input.barcode.trim(),
    );
    if (dupBc && dupBc.id !== input.id) throw new BusinessError('Código de barras já usado em outro material.');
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
    input.unit.trim().toUpperCase() || 'UN',
    input.barcode?.trim() || null,
    input.default_location_id,
    input.min_stock,
    input.max_stock,
    input.unit_cost,
    now,
    now,
  );
  track('materials', id);
  return id;
}

export function deleteMaterial(id: string): void {
  const m = getMaterial(id);
  if (m && m.quantity > 0) throw new BusinessError('Só é possível excluir materiais com saldo zero.');
  if (db.getFirstSync(
    `SELECT 1 FROM inventory_count_items i JOIN inventory_counts c ON c.id=i.count_id
     WHERE i.material_id=? AND c.status='ABERTO'
     UNION ALL SELECT 1 FROM requisition_items i JOIN requisitions r ON r.id=i.requisition_id
     WHERE i.material_id=? AND r.status IN ('PENDENTE','APROVADA') LIMIT 1`, id, id,
  )) throw new BusinessError('Material vinculado a inventário ou requisição em aberto.');
  db.runSync('UPDATE materials SET deleted = 1, updated_at = ? WHERE id = ?', nowISO(), id);
  track('materials', id, 'DELETE');
}

export function getBalances(materialId: string): StockBalance[] {
  return db.getAllSync<StockBalance>(
    `SELECT sb.material_id, sb.location_id, l.code AS location_code, sb.quantity
     FROM stock_balances sb JOIN locations l ON l.id = sb.location_id
     WHERE sb.material_id = ? AND sb.quantity <> 0 ORDER BY l.code`,
    materialId,
  );
}

function balanceAt(materialId: string, locationId: string): number {
  return (
    db.getFirstSync<{ quantity: number }>(
      'SELECT quantity FROM stock_balances WHERE material_id = ? AND location_id = ?',
      materialId,
      locationId,
    )?.quantity ?? 0
  );
}

function addBalance(materialId: string, locationId: string, delta: number): void {
  db.runSync(
    `INSERT INTO stock_balances (material_id, location_id, quantity, updated_at) VALUES (?,?,?,?)
     ON CONFLICT(material_id, location_id) DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = excluded.updated_at`,
    materialId,
    locationId,
    delta,
    nowISO(),
  );
  // Invalida somente o par SKU/endereço afetado, inclusive em inventários simultâneos.
  db.runSync(
    `UPDATE inventory_count_items SET counted=NULL, expected=(
       SELECT quantity FROM stock_balances WHERE material_id=? AND location_id=?)
     WHERE material_id=? AND location_id=? AND count_id IN
       (SELECT id FROM inventory_counts WHERE status='ABERTO')`,
    materialId, locationId, materialId, locationId,
  );
  track('stock_balances', `${materialId}:${locationId}`);
}

function totalBalance(materialId: string): number {
  return (
    db.getFirstSync<{ q: number }>(
      'SELECT COALESCE(SUM(quantity),0) AS q FROM stock_balances WHERE material_id = ?',
      materialId,
    )?.q ?? 0
  );
}

// ---------------------------------------------------------------- Movimentações

export interface MovementInput {
  material_id: string;
  type: MovementType;
  quantity: number; // em AJUSTE: novo saldo contado no endereço
  from_location_id?: string | null;
  to_location_id?: string | null;
  reason?: string | null;
  document?: string | null;
  requisition_id?: string | null;
  created_at?: string;
  user_name?: string;
}

/** Registra um movimento e atualiza os saldos. Deve rodar dentro de transação. */
function applyMovement(input: MovementInput): string | null {
  const { material_id, type } = input;
  if (!db.getFirstSync('SELECT 1 FROM materials WHERE id=? AND deleted=0', material_id))
    throw new BusinessError('Material inativo ou inexistente.');
  const qty = Number(input.quantity);
  if (!Number.isFinite(qty) || (type !== 'AJUSTE' && qty <= 0))
    throw new BusinessError('Quantidade deve ser maior que zero.');
  if (type === 'AJUSTE' && qty < 0) throw new BusinessError('Saldo contado não pode ser negativo.');

  let movedQty = qty;
  let from: string | null = null;
  let to: string | null = null;

  switch (type) {
    case 'ENTRADA':
      if (!input.to_location_id) throw new BusinessError('Informe o endereço de destino.');
      to = input.to_location_id;
      addBalance(material_id, to, qty);
      break;
    case 'SAIDA': {
      if (!input.from_location_id) throw new BusinessError('Informe o endereço de origem.');
      from = input.from_location_id;
      const avail = balanceAt(material_id, from);
      if (qty > avail) throw new BusinessError(`Saldo insuficiente no endereço (disponível: ${fmtNum(avail)}).`);
      addBalance(material_id, from, -qty);
      break;
    }
    case 'TRANSFERENCIA': {
      if (!input.from_location_id || !input.to_location_id)
        throw new BusinessError('Informe origem e destino.');
      if (input.from_location_id === input.to_location_id)
        throw new BusinessError('Origem e destino devem ser diferentes.');
      from = input.from_location_id;
      to = input.to_location_id;
      const avail = balanceAt(material_id, from);
      if (qty > avail) throw new BusinessError(`Saldo insuficiente na origem (disponível: ${fmtNum(avail)}).`);
      addBalance(material_id, from, -qty);
      addBalance(material_id, to, qty);
      break;
    }
    case 'AJUSTE': {
      const loc = input.to_location_id ?? input.from_location_id;
      if (!loc) throw new BusinessError('Informe o endereço do ajuste.');
      const before = balanceAt(material_id, loc);
      movedQty = qty - before; // diferença (positiva ou negativa)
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
    input.created_at ?? nowISO(),
  );
  track('movements', id);
  return id;
}

export function registerMovement(input: MovementInput): void {
  db.withTransactionSync(() => {
    applyMovement(input);
  });
}

export function listMovements(opts: { materialId?: string; limit?: number; type?: MovementType } = {}): MovementView[] {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (opts.materialId) {
    where.push('mv.material_id = ?');
    params.push(opts.materialId);
  }
  if (opts.type) {
    where.push('mv.type = ?');
    params.push(opts.type);
  }
  params.push(opts.limit ?? 200);
  return db.getAllSync<MovementView>(
    `SELECT mv.*, m.name AS material_name, m.sku AS material_sku, m.unit,
            lf.code AS from_code, lt.code AS to_code
     FROM movements mv JOIN materials m ON m.id = mv.material_id
     LEFT JOIN locations lf ON lf.id = mv.from_location_id
     LEFT JOIN locations lt ON lt.id = mv.to_location_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY mv.created_at DESC LIMIT ?`,
    ...params,
  );
}

// ---------------------------------------------------------------- Requisições

export interface RequisitionView extends Requisition {
  item_count: number;
}

export function listRequisitions(status?: RequisitionStatus): RequisitionView[] {
  return db.getAllSync<RequisitionView>(
    `SELECT r.*, (SELECT COUNT(*) FROM requisition_items i WHERE i.requisition_id = r.id) AS item_count
     FROM requisitions r ${status ? 'WHERE r.status = ?' : ''}
     ORDER BY CASE r.status WHEN 'PENDENTE' THEN 0 WHEN 'APROVADA' THEN 1 ELSE 2 END,
              CASE r.priority WHEN 'URGENTE' THEN 0 WHEN 'ALTA' THEN 1 WHEN 'NORMAL' THEN 2 ELSE 3 END,
              r.created_at DESC`,
    ...(status ? [status] : []),
  );
}

export function getRequisition(id: string): Requisition | null {
  return db.getFirstSync<Requisition>('SELECT * FROM requisitions WHERE id = ?', id);
}

export function getRequisitionItems(id: string): RequisitionItemView[] {
  return db.getAllSync<RequisitionItemView>(
    `SELECT i.*, m.name AS material_name, m.sku AS material_sku, m.unit,
       COALESCE((SELECT SUM(quantity) FROM stock_balances sb WHERE sb.material_id = m.id),0) AS available
     FROM requisition_items i JOIN materials m ON m.id = i.material_id
     WHERE i.requisition_id = ? ORDER BY m.name`,
    id,
  );
}

export interface RequisitionInput {
  requester: string;
  department: string;
  priority: Priority;
  notes?: string | null;
  needed_by?: string | null;
  items: { material_id: string; qty: number }[];
  created_at?: string;
  status?: RequisitionStatus;
}

export function createRequisition(input: RequisitionInput): string {
  if (!input.requester.trim()) throw new BusinessError('Informe o solicitante.');
  if (!input.department.trim()) throw new BusinessError('Informe o setor / centro de custo.');
  if (input.items.length === 0) throw new BusinessError('Adicione pelo menos um item.');
  if (input.items.some((i) => !Number.isFinite(i.qty) || !(i.qty > 0))) throw new BusinessError('Quantidades devem ser maiores que zero.');
  const id = uuid();
  const now = input.created_at ?? nowISO();
  db.withTransactionSync(() => {
    const next =
      (db.getFirstSync<{ n: number }>('SELECT COALESCE(MAX(number), 1000) + 1 AS n FROM requisitions')?.n ?? 1001);
    db.runSync(
      `INSERT INTO requisitions (id, number, requester, department, status, priority, notes, needed_by, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      id,
      next,
      input.requester.trim(),
      input.department.trim(),
      input.status ?? 'PENDENTE',
      input.priority,
      input.notes || null,
      input.needed_by || null,
      now,
      now,
    );
    for (const it of input.items) {
      db.runSync(
        'INSERT INTO requisition_items (id, requisition_id, material_id, qty_requested, qty_served) VALUES (?,?,?,?,0)',
        uuid(),
        id,
        it.material_id,
        it.qty,
      );
    }
    track('requisitions', id);
  });
  return id;
}

export function setRequisitionStatus(id: string, status: RequisitionStatus): void {
  db.runSync('UPDATE requisitions SET status = ?, updated_at = ? WHERE id = ?', status, nowISO(), id);
  track('requisitions', id);
}

/**
 * Atende a requisição: baixa os itens (saídas) a partir dos endereços com saldo,
 * começando pelo endereço padrão e depois pelos demais (maior saldo primeiro).
 * Atendimento parcial é permitido quando falta saldo.
 */
export function fulfillRequisition(id: string): { partial: boolean } {
  const req = getRequisition(id);
  if (!req) throw new BusinessError('Requisição não encontrada.');
  if (req.status !== 'APROVADA') throw new BusinessError('Somente requisições aprovadas podem ser atendidas.');
  let partial = false;
  db.withTransactionSync(() => {
    for (const item of getRequisitionItems(id)) {
      let remaining = item.qty_requested - item.qty_served;
      const mat = getMaterial(item.material_id);
      const balances = getBalances(item.material_id)
        .filter((b) => b.quantity > 0)
        .sort((a, b) =>
          a.location_id === mat?.default_location_id ? -1 : b.location_id === mat?.default_location_id ? 1 : b.quantity - a.quantity,
        );
      let served = 0;
      for (const b of balances) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, b.quantity);
        applyMovement({
          material_id: item.material_id,
          type: 'SAIDA',
          quantity: take,
          from_location_id: b.location_id,
          reason: `Requisição ${req.department}`,
          document: `REQ-${req.number}`,
          requisition_id: id,
        });
        remaining -= take;
        served += take;
      }
      if (remaining > 0) partial = true;
      db.runSync('UPDATE requisition_items SET qty_served = qty_served + ? WHERE id = ?', served, item.id);
    }
    db.runSync(
      'UPDATE requisitions SET status = ?, updated_at = ? WHERE id = ?',
      partial ? 'APROVADA' : 'ATENDIDA',
      nowISO(),
      id,
    );
    track('requisitions', id);
  });
  return { partial };
}

// ---------------------------------------------------------------- Docas e agenda

export function listDocks(onlyActive = true): Dock[] {
  return db.getAllSync<Dock>(`SELECT * FROM docks ${onlyActive ? 'WHERE active = 1' : ''} ORDER BY name`);
}

export function saveDock(input: Omit<Dock, 'id'> & { id?: string }): string {
  if (!input.name.trim()) throw new BusinessError('Informe o nome da doca.');
  if (!/^\d{2}:\d{2}$/.test(input.open_time) || !/^\d{2}:\d{2}$/.test(input.close_time))
    throw new BusinessError('Horários no formato HH:MM.');
  if (input.open_time >= input.close_time) throw new BusinessError('Abertura deve ser antes do fechamento.');
  if (!(input.slot_minutes >= 15)) throw new BusinessError('Janela mínima de 15 minutos.');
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
    input.active,
  );
  track('docks', id);
  return id;
}

export function listAppointments(fromISO: string, toISO: string, dockId?: string): AppointmentView[] {
  return db.getAllSync<AppointmentView>(
    `SELECT a.*, d.name AS dock_name FROM appointments a JOIN docks d ON d.id = a.dock_id
     WHERE a.start_at < ? AND a.end_at > ? ${dockId ? 'AND a.dock_id = ?' : ''}
     ORDER BY a.start_at`,
    toISO,
    fromISO,
    ...(dockId ? [dockId] : []),
  );
}

export function getAppointment(id: string): AppointmentView | null {
  return db.getFirstSync<AppointmentView>(
    'SELECT a.*, d.name AS dock_name FROM appointments a JOIN docks d ON d.id = a.dock_id WHERE a.id = ?',
    id,
  );
}

const BLOCKING = "('AGENDADO','CHEGOU','EM_DOCA','CONCLUIDO')";

export function findConflict(dockId: string, startISO: string, endISO: string, ignoreId?: string): AppointmentView | null {
  return db.getFirstSync<AppointmentView>(
    `SELECT a.*, d.name AS dock_name FROM appointments a JOIN docks d ON d.id = a.dock_id
     WHERE a.dock_id = ? AND a.status IN ${BLOCKING} AND a.start_at < ? AND a.end_at > ? AND a.id <> ?
     LIMIT 1`,
    dockId,
    endISO,
    startISO,
    ignoreId ?? '',
  );
}

export type AppointmentInput = Omit<
  Appointment,
  'id' | 'created_at' | 'updated_at' | 'arrived_at' | 'finished_at' | 'status'
> & { id?: string; status?: AppointmentStatus };

export function saveAppointment(input: AppointmentInput): string {
  if (!input.partner.trim())
    throw new BusinessError(input.type === 'RECEBIMENTO' ? 'Informe o fornecedor.' : 'Informe o cliente.');
  if (input.end_at <= input.start_at) throw new BusinessError('Horário final deve ser após o inicial.');
  const dock = db.getFirstSync<Dock>('SELECT * FROM docks WHERE id = ?', input.dock_id);
  if (!dock) throw new BusinessError('Selecione uma doca.');
  if (dock.type !== 'MISTA' && dock.type !== input.type)
    throw new BusinessError(`A ${dock.name} é exclusiva para ${dock.type === 'RECEBIMENTO' ? 'recebimento' : 'expedição'}.`);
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
    input.status ?? 'AGENDADO',
    input.notes || null,
    now,
    now,
  );
  track('appointments', id);
  return id;
}

export function setAppointmentStatus(id: string, status: AppointmentStatus, at = nowISO()): void {
  const extra =
    status === 'CHEGOU' || status === 'EM_DOCA'
      ? ', arrived_at = COALESCE(arrived_at, ?)'
      : status === 'CONCLUIDO'
        ? ', finished_at = ?'
        : '';
  db.runSync(
    `UPDATE appointments SET status = ?, updated_at = ? ${extra} WHERE id = ?`,
    ...(extra ? [status, nowISO(), at, id] : [status, nowISO(), id]),
  );
  track('appointments', id);
}

/** Gera as janelas de horário de uma doca em um dia, marcando as ocupadas. */
export function dockSlots(dock: Dock, day: Date, ignoreId?: string) {
  const [oh, om] = dock.open_time.split(':').map(Number);
  const [ch, cm] = dock.close_time.split(':').map(Number);
  const start = new Date(day);
  start.setHours(oh, om, 0, 0);
  const end = new Date(day);
  end.setHours(ch, cm, 0, 0);
  const busy = listAppointments(start.toISOString(), end.toISOString(), dock.id).filter(
    (a) => a.id !== ignoreId && ['AGENDADO', 'CHEGOU', 'EM_DOCA', 'CONCLUIDO'].includes(a.status),
  );
  const slots: { start: Date; end: Date; busy: AppointmentView | null; past: boolean }[] = [];
  const now = Date.now();
  for (let t = start.getTime(); t + dock.slot_minutes * 60000 <= end.getTime(); t += dock.slot_minutes * 60000) {
    const s = new Date(t);
    const e = new Date(t + dock.slot_minutes * 60000);
    const b = busy.find((a) => new Date(a.start_at) < e && new Date(a.end_at) > s) ?? null;
    slots.push({ start: s, end: e, busy: b, past: e.getTime() < now });
  }
  return slots;
}

// ---------------------------------------------------------------- Inventário

export interface InventoryCountView extends InventoryCount {
  total: number;
  counted_items: number;
  divergent: number;
}

export function listCounts(): InventoryCountView[] {
  return db.getAllSync<InventoryCountView>(
    `SELECT c.*, COUNT(i.id) AS total, SUM(CASE WHEN i.counted IS NOT NULL THEN 1 ELSE 0 END) AS counted_items,
       SUM(CASE WHEN i.counted IS NOT NULL AND i.counted <> i.expected THEN 1 ELSE 0 END) AS divergent
     FROM inventory_counts c LEFT JOIN inventory_count_items i ON i.count_id = c.id
     GROUP BY c.id ORDER BY c.created_at DESC`,
  );
}

/** Abre um inventário (contagem cíclica) congelando o saldo esperado por endereço. */
export function openCount(name: string, filter: { street?: string; category?: string } = {}): string {
  const id = uuid();
  db.withTransactionSync(() => {
    db.runSync(
      'INSERT INTO inventory_counts (id, name, status, created_at) VALUES (?,?,?,?)',
      id,
      name.trim() || 'Inventário',
      'ABERTO',
      nowISO(),
    );
    // Todo material ativo entra no endereço padrão; e todo saldo existente por endereço.
    const rows = db.getAllSync<{ material_id: string; location_id: string; quantity: number }>(
      `SELECT x.material_id, x.location_id, COALESCE(sb.quantity, 0) AS quantity FROM (
         SELECT material_id, location_id FROM stock_balances WHERE quantity <> 0
         UNION SELECT id, default_location_id FROM materials WHERE deleted = 0 AND default_location_id IS NOT NULL
       ) x
       JOIN materials m ON m.id = x.material_id AND m.deleted = 0
       JOIN locations l ON l.id = x.location_id
       LEFT JOIN stock_balances sb ON sb.material_id = x.material_id AND sb.location_id = x.location_id
       WHERE (? = '' OR l.street = ?) AND (? = '' OR m.category = ?)`,
      filter.street ?? '',
      filter.street ?? '',
      filter.category ?? '',
      filter.category ?? '',
    );
    if (rows.length === 0) throw new BusinessError('Nenhum item encontrado para o filtro informado.');
    for (const r of rows) {
      db.runSync(
        'INSERT INTO inventory_count_items (id, count_id, material_id, location_id, expected, counted) VALUES (?,?,?,?,?,NULL)',
        uuid(),
        id,
        r.material_id,
        r.location_id,
        r.quantity,
      );
    }
    track('inventory_counts', id);
  });
  return id;
}

export function getCount(id: string): InventoryCount | null {
  return db.getFirstSync<InventoryCount>('SELECT * FROM inventory_counts WHERE id = ?', id);
}

export function getCountItems(id: string): InventoryCountItemView[] {
  return db.getAllSync<InventoryCountItemView>(
    `SELECT i.*, m.name AS material_name, m.sku AS material_sku, m.unit, m.barcode, l.code AS location_code
     FROM inventory_count_items i JOIN materials m ON m.id = i.material_id JOIN locations l ON l.id = i.location_id
     WHERE i.count_id = ? ORDER BY l.code, m.name`,
    id,
  );
}

export function setCounted(itemId: string, counted: number | null): void {
  if (counted != null && (!Number.isFinite(counted) || counted < 0)) throw new BusinessError('Contagem inválida.');
  const result = db.runSync(
    `UPDATE inventory_count_items SET counted=? WHERE id=? AND count_id IN
      (SELECT id FROM inventory_counts WHERE status='ABERTO')`, counted, itemId,
  );
  if (!result.changes) throw new BusinessError('Contagem encerrada ou inexistente.');
}

/** Finaliza o inventário gerando ajustes para as divergências. */
export function finishCount(id: string): { adjustments: number } {
  let adjustments = 0;
  let stale = false;
  db.withTransactionSync(() => {
    if (getCount(id)?.status !== 'ABERTO') throw new BusinessError('Inventário encerrado ou inexistente.');
    const items = getCountItems(id);
    // Protege também contagens abertas antes desta revisão.
    for (const i of items) {
      const current = balanceAt(i.material_id, i.location_id);
      if (i.expected !== current) {
        db.runSync('UPDATE inventory_count_items SET expected=?, counted=NULL WHERE id=?', current, i.id);
        stale = true;
      }
    }
    if (stale) return;
    if (items.some((i) => i.counted == null)) throw new BusinessError('Ainda há itens sem contagem. Reconte os pendentes.');
    // A transação reverte o fechamento se algum ajuste falhar.
    db.runSync("UPDATE inventory_counts SET status = 'FINALIZADO', finished_at = ? WHERE id = ?", nowISO(), id);
    for (const i of items) {
      if (i.counted !== i.expected) {
        applyMovement({
          material_id: i.material_id,
          type: 'AJUSTE',
          quantity: i.counted as number,
          to_location_id: i.location_id,
          reason: 'Ajuste de inventário',
          document: `INV-${id.slice(0, 6).toUpperCase()}`,
        });
        adjustments++;
      }
    }
    track('inventory_counts', id);
  });
  if (stale) throw new BusinessError('O saldo mudou. Reconte os itens pendentes antes de finalizar.');
  return { adjustments };
}

// ---------------------------------------------------------------- Indicadores

export interface Dashboard {
  skuCount: number;
  stockValue: number;
  lowStock: MaterialWithStock[];
  zeroStock: number;
  movementsToday: { ENTRADA: number; SAIDA: number; TRANSFERENCIA: number; AJUSTE: number };
  pendingRequisitions: number;
  approvedRequisitions: number;
  appointmentsToday: AppointmentView[];
  dockOccupancy: { dock: Dock; usedMinutes: number; totalMinutes: number }[];
  lastAccuracy: number | null; // % de itens sem divergência no último inventário finalizado
  onTimeRate: number | null; // % de agendamentos concluídos com chegada até 15 min após o horário (últimos 30 dias)
  outflowsLast7: { day: string; qty: number }[];
}

export function dashboard(): Dashboard {
  const mats = listMaterials();
  const startDay = new Date();
  startDay.setHours(0, 0, 0, 0);
  const endDay = new Date(startDay.getTime() + 86400000);

  const mv = db.getAllSync<{ type: MovementType; n: number }>(
    'SELECT type, COUNT(*) AS n FROM movements WHERE created_at >= ? AND created_at < ? GROUP BY type',
    startDay.toISOString(),
    endDay.toISOString(),
  );
  const movementsToday = { ENTRADA: 0, SAIDA: 0, TRANSFERENCIA: 0, AJUSTE: 0 };
  mv.forEach((r) => (movementsToday[r.type] = r.n));

  const reqs = db.getAllSync<{ status: string; n: number }>(
    'SELECT status, COUNT(*) AS n FROM requisitions GROUP BY status',
  );
  const reqCount = (s: string) => reqs.find((r) => r.status === s)?.n ?? 0;

  const appointmentsToday = listAppointments(startDay.toISOString(), endDay.toISOString()).filter(
    (a) => a.status !== 'CANCELADO',
  );

  const dockOccupancy = listDocks().map((dock) => {
    const [oh, om] = dock.open_time.split(':').map(Number);
    const [ch, cm] = dock.close_time.split(':').map(Number);
    const totalMinutes = ch * 60 + cm - (oh * 60 + om);
    const usedMinutes = appointmentsToday
      .filter((a) => a.dock_id === dock.id && a.status !== 'NAO_COMPARECEU')
      .reduce((s, a) => s + (new Date(a.end_at).getTime() - new Date(a.start_at).getTime()) / 60000, 0);
    return { dock, usedMinutes, totalMinutes };
  });

  const lastCount = db.getFirstSync<{ id: string }>(
    "SELECT id FROM inventory_counts WHERE status = 'FINALIZADO' ORDER BY finished_at DESC LIMIT 1",
  );
  let lastAccuracy: number | null = null;
  if (lastCount) {
    const r = db.getFirstSync<{ total: number; ok: number }>(
      'SELECT COUNT(*) AS total, SUM(CASE WHEN counted = expected THEN 1 ELSE 0 END) AS ok FROM inventory_count_items WHERE count_id = ?',
      lastCount.id,
    );
    if (r && r.total > 0) lastAccuracy = (r.ok / r.total) * 100;
  }

  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const punct = db.getFirstSync<{ total: number; ok: number }>(
    `SELECT COUNT(*) AS total,
       SUM(CASE WHEN arrived_at IS NOT NULL AND (julianday(arrived_at) - julianday(start_at)) * 1440 <= 15 THEN 1 ELSE 0 END) AS ok
     FROM appointments WHERE start_at >= ? AND start_at < ? AND status IN ('CONCLUIDO','NAO_COMPARECEU')`,
    since,
    nowISO(),
  );
  const onTimeRate = punct && punct.total > 0 ? (punct.ok / punct.total) * 100 : null;

  const outflowsLast7: { day: string; qty: number }[] = [];
  for (let d = 6; d >= 0; d--) {
    const s = new Date(startDay.getTime() - d * 86400000);
    const e = new Date(s.getTime() + 86400000);
    const q =
      db.getFirstSync<{ q: number }>(
        "SELECT COUNT(*) AS q FROM movements WHERE type = 'SAIDA' AND created_at >= ? AND created_at < ?",
        s.toISOString(),
        e.toISOString(),
      )?.q ?? 0;
    outflowsLast7.push({ day: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][s.getDay()], qty: q });
  }

  return {
    skuCount: mats.length,
    stockValue: mats.reduce((s, m) => s + m.quantity * m.unit_cost, 0),
    lowStock: mats.filter((m) => m.quantity <= m.min_stock).sort((a, b) => a.quantity / (a.min_stock || 1) - b.quantity / (b.min_stock || 1)),
    zeroStock: mats.filter((m) => m.quantity <= 0).length,
    movementsToday,
    pendingRequisitions: reqCount('PENDENTE'),
    approvedRequisitions: reqCount('APROVADA'),
    appointmentsToday,
    dockOccupancy,
    lastAccuracy,
    onTimeRate,
    outflowsLast7,
  };
}

export function pendingSyncCount(): number {
  return db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox WHERE synced_at IS NULL')?.n ?? 0;
}

// ---------------------------------------------------------------- util

export function fmtNum(n: number): string {
  const r = Math.round(n * 100) / 100;
  return r.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}
