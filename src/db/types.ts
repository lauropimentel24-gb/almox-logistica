// Modelo de dados do Almox (offline-first).
// Todo registro tem id texto (UUID gerado no aparelho), created_at/updated_at em ISO
// e passa pela tabela sync_outbox para uma futura sincronização com servidor.

export type ISODate = string;

export interface Location {
  id: string;
  code: string; // ex.: A-01-03 (rua-prateleira-posição)
  street: string; // rua / corredor
  shelf: string; // prateleira / estante
  position: string; // posição / nível
  description: string | null;
}

export interface Material {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  category: string | null;
  unit: string; // UN, CX, KG, M, L, PC, RL...
  barcode: string | null;
  default_location_id: string | null;
  min_stock: number;
  max_stock: number | null;
  unit_cost: number;
  created_at: ISODate;
  updated_at: ISODate;
  deleted: number;
}

export interface MaterialWithStock extends Material {
  quantity: number;
  location_code: string | null;
}

export interface StockBalance {
  material_id: string;
  location_id: string;
  location_code: string;
  quantity: number;
}

export type MovementType = 'ENTRADA' | 'SAIDA' | 'TRANSFERENCIA' | 'AJUSTE';

export interface Movement {
  id: string;
  material_id: string;
  type: MovementType;
  quantity: number; // sempre positivo; em AJUSTE pode ser negativo (diferença)
  from_location_id: string | null;
  to_location_id: string | null;
  balance_after: number; // saldo total do material após o movimento
  reason: string | null;
  document: string | null; // NF, requisição, OS...
  user_name: string;
  requisition_id: string | null;
  created_at: ISODate;
}

export interface MovementView extends Movement {
  material_name: string;
  material_sku: string;
  unit: string;
  from_code: string | null;
  to_code: string | null;
}

export type RequisitionStatus = 'PENDENTE' | 'APROVADA' | 'ATENDIDA' | 'REJEITADA' | 'CANCELADA';
export type Priority = 'BAIXA' | 'NORMAL' | 'ALTA' | 'URGENTE';

export interface Requisition {
  id: string;
  number: number;
  requester: string;
  department: string;
  status: RequisitionStatus;
  priority: Priority;
  notes: string | null;
  needed_by: ISODate | null;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface RequisitionItem {
  id: string;
  requisition_id: string;
  material_id: string;
  qty_requested: number;
  qty_served: number;
}

export interface RequisitionItemView extends RequisitionItem {
  material_name: string;
  material_sku: string;
  unit: string;
  available: number;
}

export type DockType = 'RECEBIMENTO' | 'EXPEDICAO' | 'MISTA';

export interface Dock {
  id: string;
  name: string;
  type: DockType;
  open_time: string; // HH:MM
  close_time: string; // HH:MM
  slot_minutes: number;
  active: number;
}

export type AppointmentType = 'RECEBIMENTO' | 'EXPEDICAO';
export type AppointmentStatus =
  | 'AGENDADO'
  | 'CHEGOU'
  | 'EM_DOCA'
  | 'CONCLUIDO'
  | 'NAO_COMPARECEU'
  | 'CANCELADO';

export interface Appointment {
  id: string;
  type: AppointmentType;
  dock_id: string;
  partner: string; // fornecedor (recebimento) ou cliente (expedição)
  carrier: string | null;
  vehicle_plate: string | null;
  driver: string | null;
  document: string | null; // NF / pedido
  volumes: number | null;
  start_at: ISODate;
  end_at: ISODate;
  status: AppointmentStatus;
  arrived_at: ISODate | null;
  finished_at: ISODate | null;
  notes: string | null;
  created_at: ISODate;
  updated_at: ISODate;
}

export interface AppointmentView extends Appointment {
  dock_name: string;
}

export type CountStatus = 'ABERTO' | 'FINALIZADO';

export interface InventoryCount {
  id: string;
  name: string;
  status: CountStatus;
  created_at: ISODate;
  finished_at: ISODate | null;
}

export interface InventoryCountItem {
  id: string;
  count_id: string;
  material_id: string;
  location_id: string;
  expected: number;
  counted: number | null;
}

export interface InventoryCountItemView extends InventoryCountItem {
  material_name: string;
  material_sku: string;
  unit: string;
  location_code: string;
  barcode: string | null;
}
