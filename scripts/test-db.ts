// Testa as regras de negócio e o seed num SQLite em memória (Node 22+, node:sqlite).
// Uso: npm run test:db
import assert from 'node:assert/strict';
import { migrate, openDb } from '../src/db/database';
import { seedDatabase } from '../src/db/seed';
import * as r from '../src/db/repo';

await openDb();
migrate();
seedDatabase(true);

const d = r.dashboard();
console.log('SKUs', d.skuCount, '| abaixo do mínimo', d.lowStock.length, '| valor', d.stockValue.toFixed(2));
console.log('agendamentos hoje', d.appointmentsToday.length, '| acurácia', d.lastAccuracy?.toFixed(1), '| pontualidade', d.onTimeRate?.toFixed(1));
console.log('requisições pendentes', d.pendingRequisitions, '| aprovadas', d.approvedRequisitions);
assert.equal(d.skuCount, 24);
assert.ok(d.lowStock.length >= 3, 'seed deve gerar alertas');
assert.ok(d.appointmentsToday.length >= 6);

// Entrada / saída / transferência
const mat = r.findMaterialByCode('7891000100011')!;
assert.ok(mat, 'busca por EAN');
const before = mat.quantity;
const locs = r.listLocations();
r.registerMovement({ material_id: mat.id, type: 'ENTRADA', quantity: 10, to_location_id: mat.default_location_id });
assert.equal(r.getMaterial(mat.id)!.quantity, before + 10);
const other = locs.find((l) => l.id !== mat.default_location_id)!;
r.registerMovement({ material_id: mat.id, type: 'TRANSFERENCIA', quantity: 4, from_location_id: mat.default_location_id, to_location_id: other.id });
assert.equal(r.getMaterial(mat.id)!.quantity, before + 10, 'transferência não altera total');
assert.ok(r.getBalances(mat.id).some((b) => b.location_id === other.id && b.quantity >= 4));
assert.throws(() => r.registerMovement({ material_id: mat.id, type: 'SAIDA', quantity: 99999, from_location_id: mat.default_location_id }), r.BusinessError);
r.registerMovement({ material_id: mat.id, type: 'SAIDA', quantity: 4, from_location_id: other.id });

// Requisição: criar -> aprovar -> atender
const reqId = r.createRequisition({ requester: 'Teste', department: 'QA', priority: 'NORMAL', items: [{ material_id: mat.id, qty: 2 }] });
r.setRequisitionStatus(reqId, 'APROVADA');
const q0 = r.getMaterial(mat.id)!.quantity;
assert.equal(r.fulfillRequisition(reqId).partial, false);
assert.equal(r.getMaterial(mat.id)!.quantity, q0 - 2);
assert.equal(r.getRequisition(reqId)!.status, 'ATENDIDA');

// Agenda: conflito de doca
const dock = r.listDocks().find((x) => x.type === 'MISTA')!;
const s = new Date(); s.setDate(s.getDate() + 20); s.setHours(10, 0, 0, 0);
const e = new Date(s.getTime() + 3600000);
r.saveAppointment({ type: 'RECEBIMENTO', dock_id: dock.id, partner: 'Fornecedor X', carrier: null, vehicle_plate: null, driver: null, document: null, volumes: null, start_at: s.toISOString(), end_at: e.toISOString(), notes: null });
assert.throws(() => r.saveAppointment({ type: 'EXPEDICAO', dock_id: dock.id, partner: 'Cliente Y', carrier: null, vehicle_plate: null, driver: null, document: null, volumes: null, start_at: new Date(s.getTime() + 1800000).toISOString(), end_at: new Date(e.getTime() + 1800000).toISOString(), notes: null }), /Conflito/);
const slots = r.dockSlots(dock, s);
assert.ok(slots.some((x) => x.busy), 'janela ocupada');
const expOnly = r.listDocks().find((x) => x.type === 'EXPEDICAO')!;
assert.throws(() => r.saveAppointment({ type: 'RECEBIMENTO', dock_id: expOnly.id, partner: 'F', carrier: null, vehicle_plate: null, driver: null, document: null, volumes: null, start_at: s.toISOString(), end_at: e.toISOString(), notes: null }), /exclusiva/);

// Inventário com divergência
const cid = r.openCount('Teste', { street: 'B' });
const items = r.getCountItems(cid);
items.forEach((it, i) => r.setCounted(it.id, i === 0 ? it.expected + 3 : it.expected));
const q1 = r.getMaterial(items[0].material_id)!.quantity;
assert.equal(r.finishCount(cid).adjustments, 1);
assert.equal(r.getMaterial(items[0].material_id)!.quantity, q1 + 3);

// Cadastro com SKU duplicado
assert.throws(() => r.saveMaterial({ sku: 'epi-001', name: 'x', description: null, category: null, unit: 'UN', barcode: null, default_location_id: null, min_stock: 0, max_stock: null, unit_cost: 0 }), /já cadastrado/);

console.log('fila de sincronização:', r.pendingSyncCount(), 'alterações');
console.log('OK - todos os testes passaram');
