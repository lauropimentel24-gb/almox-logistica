import { db, getSetting, setSetting, wipeAll } from './database';
import {
  createRequisition,
  finishCount,
  fulfillRequisition,
  getCountItems,
  openCount,
  registerMovement,
  saveAppointment,
  saveDock,
  saveLocation,
  saveMaterial,
  setAppointmentStatus,
  setCounted,
  setRequisitionStatus,
} from './repo';

// Dados fictícios para demonstração. Empresas e pessoas são inventadas.

const STREETS = ['A', 'B', 'C', 'D'];

type SeedMat = [sku: string, name: string, category: string, unit: string, min: number, max: number, cost: number, ean: string];

const MATERIALS: SeedMat[] = [
  ['EPI-001', 'Luva de vaqueta', 'EPI', 'PR', 30, 120, 18.9, '7891000100011'],
  ['EPI-002', 'Óculos de proteção incolor', 'EPI', 'UN', 20, 80, 9.5, '7891000100028'],
  ['EPI-003', 'Protetor auricular plug', 'EPI', 'PR', 50, 300, 1.8, '7891000100035'],
  ['EPI-004', 'Capacete aba frontal branco', 'EPI', 'UN', 10, 40, 32.0, '7891000100042'],
  ['EPI-005', 'Botina de segurança nº 42', 'EPI', 'PR', 8, 30, 89.9, '7891000100059'],
  ['ELE-001', 'Cabo flexível 2,5 mm² azul', 'Elétrico', 'RL', 5, 20, 189.0, '7891000200014'],
  ['ELE-002', 'Disjuntor DIN 20A', 'Elétrico', 'UN', 15, 60, 14.7, '7891000200021'],
  ['ELE-003', 'Lâmpada LED tubular 18W', 'Elétrico', 'UN', 24, 100, 12.4, '7891000200038'],
  ['ELE-004', 'Fita isolante 19 mm x 20 m', 'Elétrico', 'UN', 20, 80, 6.2, '7891000200045'],
  ['HID-001', 'Tubo PVC soldável 25 mm (6 m)', 'Hidráulico', 'BR', 10, 40, 21.5, '7891000300017'],
  ['HID-002', 'Joelho 90° PVC 25 mm', 'Hidráulico', 'UN', 40, 150, 0.9, '7891000300024'],
  ['HID-003', 'Registro de esfera 3/4"', 'Hidráulico', 'UN', 6, 25, 38.0, '7891000300031'],
  ['MEC-001', 'Parafuso sextavado M10 x 50', 'Fixação', 'CX', 4, 20, 45.0, '7891000400010'],
  ['MEC-002', 'Porca sextavada M10', 'Fixação', 'CX', 4, 20, 22.0, '7891000400027'],
  ['MEC-003', 'Rolamento 6205 2RS', 'Mecânico', 'UN', 6, 24, 27.3, '7891000400034'],
  ['MEC-004', 'Graxa de lítio 1 kg', 'Lubrificante', 'KG', 5, 20, 34.9, '7891000400041'],
  ['EMB-001', 'Caixa de papelão 40x30x30', 'Embalagem', 'UN', 100, 500, 3.6, '7891000500013'],
  ['EMB-002', 'Fita adesiva transparente 48 mm', 'Embalagem', 'UN', 36, 150, 5.1, '7891000500020'],
  ['EMB-003', 'Filme stretch 50 cm', 'Embalagem', 'RL', 10, 40, 42.0, '7891000500037'],
  ['EMB-004', 'Palete PBR madeira', 'Embalagem', 'UN', 20, 80, 55.0, '7891000500044'],
  ['LIM-001', 'Pano de limpeza (estopa) 1 kg', 'Limpeza', 'KG', 10, 40, 11.0, '7891000600016'],
  ['LIM-002', 'Detergente desengraxante 5 L', 'Limpeza', 'GL', 4, 16, 49.0, '7891000600023'],
  ['ESC-001', 'Papel A4 75 g (resma)', 'Escritório', 'RM', 10, 50, 27.9, '7891000700019'],
  ['ESC-002', 'Etiqueta térmica 100x150 mm', 'Escritório', 'RL', 6, 30, 31.5, '7891000700026'],
];

// Quantidade inicial recebida (alguns ficam abaixo do mínimo após as saídas).
const INITIAL: Record<string, number> = {
  'EPI-001': 80, 'EPI-002': 25, 'EPI-003': 200, 'EPI-004': 12, 'EPI-005': 10,
  'ELE-001': 6, 'ELE-002': 40, 'ELE-003': 30, 'ELE-004': 50,
  'HID-001': 30, 'HID-002': 120, 'HID-003': 8,
  'MEC-001': 12, 'MEC-002': 10, 'MEC-003': 9, 'MEC-004': 8,
  'EMB-001': 380, 'EMB-002': 90, 'EMB-003': 22, 'EMB-004': 45,
  'LIM-001': 20, 'LIM-002': 6, 'ESC-001': 18, 'ESC-002': 12,
};

const SUPPLIERS = [
  'Distribuidora Paraná EPI',
  'EletroSul Materiais',
  'Hidro Center Atacado',
  'Rolamentos Brasil Ltda',
  'Embalagens Litoral',
  'Papelaria Comercial Andrade',
];
const CUSTOMERS = ['Obra Residencial Vila Nova', 'Filial Campinas', 'Cliente Metalúrgica Souza', 'Filial Joinville'];
const CARRIERS = ['Translog Rápido', 'Expresso Serra Azul', 'Frota própria', 'Rodo Cargas Sul'];
const PLATES = ['RTA4B21', 'QWE2C33', 'BRA2E19', 'MKP7H45', 'FGT1J08', 'LOP3K77'];
const DRIVERS = ['João Pereira', 'Marcos Lima', 'Ana Ribeiro', 'Carlos Souza', 'Paulo Mendes'];

function daysAgo(d: number, h = 9, m = 0): Date {
  const x = new Date();
  x.setDate(x.getDate() - d);
  x.setHours(h, m, 0, 0);
  return x;
}

function rnd(seed: { v: number }): number {
  // gerador determinístico simples (LCG) para o seed ser reprodutível
  seed.v = (seed.v * 1664525 + 1013904223) % 4294967296;
  return seed.v / 4294967296;
}

export function isSeeded(): boolean {
  return getSetting('seeded') === '1';
}

export function seedDatabase(force = false): void {
  if (!force && isSeeded()) return;
  if (force) wipeAll();
  const rng = { v: 42 };

  // Endereços: 4 ruas x 3 prateleiras x 3 posições
  const locByCode: Record<string, string> = {};
  for (const s of STREETS)
    for (let p = 1; p <= 3; p++)
      for (let pos = 1; pos <= 3; pos++) {
        const id = saveLocation({ street: s, shelf: String(p), position: String(pos), description: null });
        locByCode[`${s}-0${p}-0${pos}`] = id;
      }
  const codes = Object.keys(locByCode);
  const catStreet: Record<string, string> = {
    EPI: 'A', Elétrico: 'B', Hidráulico: 'C', Fixação: 'C', Mecânico: 'C', Lubrificante: 'C',
    Embalagem: 'D', Limpeza: 'A', Escritório: 'A',
  };

  // Materiais
  const matId: Record<string, string> = {};
  const matLoc: Record<string, string> = {};
  const counter: Record<string, number> = {};
  for (const [sku, name, category, unit, min, max, cost, ean] of MATERIALS) {
    const st = catStreet[category] ?? 'A';
    counter[st] = (counter[st] ?? 0) + 1;
    const n = counter[st] - 1;
    const code = `${st}-0${(Math.floor(n / 3) % 3) + 1}-0${(n % 3) + 1}`;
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
      description: null,
    });
  }

  // Entradas iniciais há 20 dias
  for (const sku of Object.keys(INITIAL)) {
    registerMovement({
      material_id: matId[sku],
      type: 'ENTRADA',
      quantity: INITIAL[sku],
      to_location_id: matLoc[sku],
      reason: 'Saldo inicial',
      document: 'IMPLANTAÇÃO',
      created_at: daysAgo(20, 8).toISOString(),
      user_name: 'Sistema',
    });
  }

  // Docas
  const doca1 = saveDock({ name: 'Doca 01', type: 'RECEBIMENTO', open_time: '07:00', close_time: '17:00', slot_minutes: 60, active: 1 });
  const doca2 = saveDock({ name: 'Doca 02', type: 'MISTA', open_time: '07:00', close_time: '18:00', slot_minutes: 60, active: 1 });
  const doca3 = saveDock({ name: 'Doca 03', type: 'EXPEDICAO', open_time: '08:00', close_time: '18:00', slot_minutes: 30, active: 1 });

  // Movimentos diários dos últimos 14 dias
  const skus = Object.keys(matId);
  const users = ['Rafael (almox.)', 'Juliana (almox.)'];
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
            material_id: matId[sku], type: 'SAIDA', quantity: q, from_location_id: matLoc[sku],
            reason: ['Manutenção', 'Produção', 'Expedição', 'Obra'][Math.floor(rnd(rng) * 4)],
            created_at: when.toISOString(), user_name: users[i % 2],
          });
        } else if (kind < 0.9) {
          const q = Math.max(1, Math.round(INITIAL[sku] * (0.1 + rnd(rng) * 0.2)));
          registerMovement({
            material_id: matId[sku], type: 'ENTRADA', quantity: q, to_location_id: matLoc[sku],
            reason: 'Compra', document: `NF ${10200 + Math.floor(rnd(rng) * 800)}`,
            created_at: when.toISOString(), user_name: users[i % 2],
          });
        } else {
          const to = locByCode[codes[Math.floor(rnd(rng) * codes.length)]];
          registerMovement({
            material_id: matId[sku], type: 'TRANSFERENCIA', quantity: 1 + Math.floor(rnd(rng) * 3),
            from_location_id: matLoc[sku], to_location_id: to, reason: 'Reorganização',
            created_at: when.toISOString(), user_name: users[i % 2],
          });
        }
      } catch {
        // saldo insuficiente no seed: ignora
      }
    }
  }

  // Força alguns itens abaixo do mínimo para os alertas
  const forceLow: [string, number][] = [['EPI-005', 7], ['ELE-001', 4], ['MEC-003', 5], ['LIM-002', 4], ['ESC-002', 7]];
  for (const [sku, q] of forceLow) {
    try {
      registerMovement({
        material_id: matId[sku], type: 'SAIDA', quantity: q, from_location_id: matLoc[sku],
        reason: 'Manutenção corretiva', created_at: daysAgo(0, 8, 15).toISOString(), user_name: users[0],
      });
    } catch {
      /* ignora */
    }
  }

  // Inventário finalizado (há 5 dias) com 2 divergências
  const countId = openCount('Inventário cíclico rua A', { street: 'A' });
  db.runSync('UPDATE inventory_counts SET created_at = ? WHERE id = ?', daysAgo(5, 14).toISOString(), countId);
  getCountItems(countId).forEach((it, idx) => {
    const diff = idx === 1 ? -2 : idx === 4 ? 1 : 0;
    setCounted(it.id, Math.max(0, it.expected + diff));
  });
  finishCount(countId);
  db.runSync('UPDATE inventory_counts SET finished_at = ? WHERE id = ?', daysAgo(5, 16).toISOString(), countId);

  // Inventário aberto para demonstrar a contagem
  openCount('Inventário cíclico rua C', { street: 'C' });

  // Requisições
  const r1 = createRequisition({
    requester: 'Eduardo Martins', department: 'Manutenção', priority: 'URGENTE',
    notes: 'Troca de rolamentos da esteira 2', items: [{ material_id: matId['MEC-003'], qty: 4 }, { material_id: matId['MEC-004'], qty: 1 }],
  });
  void r1;
  createRequisition({
    requester: 'Fernanda Alves', department: 'Produção', priority: 'NORMAL',
    items: [{ material_id: matId['EPI-001'], qty: 10 }, { material_id: matId['EPI-003'], qty: 20 }],
  });
  const r3 = createRequisition({
    requester: 'Lucas Prado', department: 'Expedição', priority: 'ALTA',
    items: [{ material_id: matId['EMB-001'], qty: 50 }, { material_id: matId['EMB-002'], qty: 12 }, { material_id: matId['EMB-003'], qty: 2 }],
  });
  setRequisitionStatus(r3, 'APROVADA');
  const r4 = createRequisition({
    requester: 'Beatriz Costa', department: 'Administrativo', priority: 'BAIXA',
    items: [{ material_id: matId['ESC-001'], qty: 3 }], created_at: daysAgo(3, 10).toISOString(),
  });
  setRequisitionStatus(r4, 'APROVADA');
  fulfillRequisition(r4);
  const r5 = createRequisition({
    requester: 'Eduardo Martins', department: 'Manutenção', priority: 'NORMAL',
    items: [{ material_id: matId['ELE-002'], qty: 200 }], created_at: daysAgo(2, 11).toISOString(),
  });
  setRequisitionStatus(r5, 'REJEITADA');

  // Agendamentos: últimos 7 dias (histórico) + próximos 7 dias
  for (let d = -7; d <= 7; d++) {
    const day = daysAgo(-d, 0);
    if (day.getDay() === 0) continue; // sem domingo
    const plan: [string, 'RECEBIMENTO' | 'EXPEDICAO', number][] = [
      [doca1, 'RECEBIMENTO', 8],
      [doca1, 'RECEBIMENTO', 10],
      [doca2, 'RECEBIMENTO', 13],
      [doca2, 'EXPEDICAO', 9],
      [doca3, 'EXPEDICAO', 14],
      [doca3, 'EXPEDICAO', 16],
    ];
    plan.forEach(([dock, type, hour], i) => {
      if (rnd(rng) < 0.25 && d !== 0) return;
      const s = daysAgo(-d, hour, 0);
      const dur = dock === doca3 ? 30 * (1 + Math.floor(rnd(rng) * 2)) : 60;
      const e = new Date(s.getTime() + dur * 60000);
      const partner = type === 'RECEBIMENTO' ? SUPPLIERS[(i + d + 14) % SUPPLIERS.length] : CUSTOMERS[(i + d + 14) % CUSTOMERS.length];
      const id = saveAppointment({
        type, dock_id: dock, partner,
        carrier: CARRIERS[Math.floor(rnd(rng) * CARRIERS.length)],
        vehicle_plate: PLATES[Math.floor(rnd(rng) * PLATES.length)],
        driver: DRIVERS[Math.floor(rnd(rng) * DRIVERS.length)],
        document: type === 'RECEBIMENTO' ? `NF ${11000 + Math.floor(rnd(rng) * 900)}` : `PED ${5000 + Math.floor(rnd(rng) * 500)}`,
        volumes: 5 + Math.floor(rnd(rng) * 40), start_at: s.toISOString(), end_at: e.toISOString(), notes: null,
      });
      const isPast = e.getTime() < Date.now();
      if (isPast) {
        const r = rnd(rng);
        if (r < 0.08) setAppointmentStatus(id, 'NAO_COMPARECEU');
        else {
          const delay = r < 0.25 ? 20 + Math.floor(rnd(rng) * 40) : Math.floor(rnd(rng) * 12) - 5;
          setAppointmentStatus(id, 'CHEGOU', new Date(s.getTime() + delay * 60000).toISOString());
          setAppointmentStatus(id, 'CONCLUIDO', new Date(e.getTime() + delay * 60000).toISOString());
        }
      } else if (s.getTime() < Date.now()) {
        setAppointmentStatus(id, 'EM_DOCA', new Date(s.getTime() + 5 * 60000).toISOString());
      }
    });
  }

  // O seed não precisa ir para a fila de sincronização.
  db.execSync('DELETE FROM sync_outbox');
  setSetting('seeded', '1');
  if (!getSetting('user_name')) setSetting('user_name', 'Almoxarife');
}
