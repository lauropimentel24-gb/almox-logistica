import * as r from '../src/db/repo';
import { getSetting, setSetting, nowISO } from '../src/db/database';
import { run, one, all } from './sqlite.js';
export const roles = ['Administrador', 'Supervisor', 'Almoxarife', 'Conferente', 'Solicitante'];
const [A, S, M, C, P] = roles;
const permissions = {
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
  adjust: [A, S],
};
export const actions = (role) => Object.keys(permissions).filter((k) => permissions[k].includes(role));
export function check(test, msg = 'Dados inválidos ou incompletos.') {
  if (!test) throw new r.BusinessError(msg);
}
export function str(v, optional = false, max = 160) {
  check(typeof v === 'string' && v.trim().length <= max && (optional || v.trim()));
  return v.trim();
}
const opt = (v) => str(v ?? '', true);
const pick = (v, list) => {
  check(list.includes(v));
  return v;
};
const rnd = (n) => Math.round(n * 1000) / 1000;
function number(v, zero = false, integer = false) {
  check(
    (typeof v === 'number' || typeof v === 'string') && /^\d{1,8}([.,]\d{1,3})?$/.test(String(v)),
    'Use números positivos com até três casas decimais.',
  );
  const x = Number(String(v).replace(',', '.'));
  check(zero || x > 0, 'Informe quantidade maior que zero.');
  check(!integer || Number.isInteger(x), 'A unidade exige quantidade inteira.');
  return x;
}
const qty = (unit, n, zero = false) => number(n, zero, !['KG', 'L', 'M'].includes(unit));
export const day = () => new Date(Date.now() - 10800000).toISOString().slice(0, 10);
function date(v) {
  check(
    typeof v === 'string' &&
      /^\d{4}-\d\d-\d\d$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    'Data inválida.',
  );
  return v;
}
const material = (id) => {
  const m = r.getMaterial(str(id));
  check(m, 'Material não encontrado.');
  return m;
};
const location = (id) => {
  check(one('SELECT 1 FROM locations WHERE id=?', str(id)), 'Selecione o endereço.');
  return id;
};
const plan = (id) => one('SELECT * FROM planning WHERE mat=?', id) || { rotation: 'FIFO', expiryRequired: 0 };
const held = (mat, skip = '') =>
  one(
    'SELECT COALESCE(sum(h.qty),0) q FROM holds h JOIN requisition_items i ON i.id=h.item WHERE i.material_id=? AND i.id<>?',
    mat,
    skip,
  ).q;
const usable = (mat) =>
  one("SELECT COALESCE(sum(qty),0) q FROM lots WHERE mat=? AND (expiry='' OR expiry>=?)", mat, day()).q;
function deposit(mat, loc, batch, expiry, q, entered = nowISO()) {
  if (q > 0)
    run('INSERT INTO lots VALUES(?,?,?,?,?,?,?)', crypto.randomUUID(), mat, loc, batch, expiry, entered, q);
}
function move(mat, loc, q, doc, reason, from = null, req = null, type = from ? 'SAIDA' : 'ENTRADA') {
  r.registerMovement({
    material_id: mat,
    type,
    quantity: q,
    from_location_id: from,
    to_location_id: loc,
    reason,
    document: doc,
    requisition_id: req,
  });
  run('UPDATE stock_balances SET quantity=round(quantity,3) WHERE material_id=?', mat);
  return one('SELECT id FROM movements ORDER BY rowid DESC LIMIT 1').id;
}
function trace(mid, batch, expiry, q) {
  run('INSERT INTO flow(mid,batch,expiry,qty) VALUES(?,?,?,?)', mid, batch, expiry, q);
}
function take(m, loc, q, doc, reason, { to, req, item, issue } = {}) {
  check(
    to || rnd(usable(m.id) - held(m.id, item)) >= q,
    'Quantidade indisponível. Confira reservas e vencimentos.',
  );
  const order = plan(m.id).rotation === 'FEFO' ? "coalesce(nullif(expiry,''),'9999-12-31')," : '';
  const rows = all(
    "SELECT * FROM lots WHERE mat=? AND qty>0 AND (expiry='' OR expiry>=?) ORDER BY " +
      order +
      'entered,rowid',
    m.id,
    day(),
  );
  const list = rows.filter((x) => x.loc === loc);
  check(rnd(list.reduce((a, b) => a + b.qty, 0)) >= q, 'Saldo válido insuficiente no endereço.');
  if (!to) {
    const recommended = rows[0];
    check(
      recommended?.loc === loc,
      'Retire primeiro em ' +
        one('SELECT code FROM locations WHERE id=?', recommended.loc).code +
        ' · lote ' +
        recommended.batch,
    );
    let first = 0;
    for (const row of rows) {
      if (row.loc !== loc) break;
      first += row.qty;
    }
    check(
      q <= rnd(first),
      'Confirme primeiro ' + rnd(first) + ' neste endereço para respeitar a ordem dos lotes.',
    );
  }
  const mid = move(m.id, to || null, q, doc, reason, loc, req, to ? 'TRANSFERENCIA' : 'SAIDA');
  for (const x of list) {
    if (!q) break;
    const n = Math.min(q, x.qty);
    run('UPDATE lots SET qty=round(qty-?,3) WHERE id=?', n, x.id);
    if (to) deposit(m.id, to, x.batch, x.expiry, n, x.entered);
    if (issue) run('INSERT INTO portions VALUES(?,?,?,?,?)', issue, x.batch, x.expiry, x.entered, n);
    trace(mid, x.batch, x.expiry, n);
    q = rnd(q - n);
  }
}
function reserve(id) {
  for (const it of r.getRequisitionItems(id)) {
    const free = rnd(usable(it.material_id) - held(it.material_id, it.id));
    run(
      'INSERT OR REPLACE INTO holds VALUES(?,?)',
      it.id,
      Math.max(0, Math.min(free, rnd(it.qty_requested - it.qty_served))),
    );
  }
}
function adjustLot(mat, loc, batch, expiry, counted, doc, reason) {
  const rows = all(
    'SELECT * FROM lots WHERE mat=? AND loc=? AND batch=? AND expiry=? AND qty>0 ORDER BY entered',
    mat,
    loc,
    batch,
    expiry,
  );
  const delta = rnd(counted - rows.reduce((a, b) => a + b.qty, 0));
  check(delta !== 0, 'Sem diferença de saldo.');
  const before =
    one('SELECT quantity FROM stock_balances WHERE material_id=? AND location_id=?', mat, loc)?.quantity || 0;
  if (delta > 0) deposit(mat, loc, batch, expiry, delta);
  else {
    let remove = -delta;
    for (const x of rows) {
      const n = Math.min(x.qty, remove);
      run('UPDATE lots SET qty=round(qty-?,3) WHERE id=?', n, x.id);
      remove = rnd(remove - n);
      if (!remove) break;
    }
  }
  check(rnd(usable(mat) - held(mat)) >= 0, 'Resolva as reservas antes do ajuste.');
  trace(move(mat, loc, rnd(before + delta), doc, reason, null, null, 'AJUSTE'), batch, expiry, delta);
}
export function operate(a, p, user, addUser) {
  const u = user.login;
  setSetting('user_name', u);
  const id = () => str(p.id);
  const newId = crypto.randomUUID();
  switch (a) {
    case 'user':
      addUser(str(p.login).toLowerCase(), pick(p.role, roles), p.password);
      break;
    case 'disable':
      check(id() !== u, 'Não é possível desativar sua própria conta.');
      check(run('UPDATE users SET enabled=0 WHERE login=? AND enabled=1', id()).changes);
      break;
    case 'location':
      r.saveLocation({
        street: str(p.street).toUpperCase(),
        shelf: str(p.shelf),
        position: str(p.position),
        description: opt(p.note),
      });
      break;
    case 'material': {
      const unit = pick(p.unit, ['UN', 'PC', 'PR', 'KG', 'M', 'L', 'RL', 'CX', 'BR', 'GL', 'RM', 'PCT']);
      const mat = r.saveMaterial({
        name: str(p.name),
        sku: str(p.sku),
        barcode: opt(p.barcode),
        description: null,
        category: str(p.category),
        unit,
        min_stock: qty(unit, p.min, true),
        max_stock: qty(unit, p.max, true),
        unit_cost: number(p.cost, true),
        default_location_id: location(p.loc),
      });
      run(
        'INSERT INTO planning VALUES(?,7,?,0,?,?)',
        mat,
        Number(p.min.toString().replace(',', '.')),
        p.expiryRequired ? 'FEFO' : 'FIFO',
        p.expiryRequired ? 1 : 0,
      );
      break;
    }
    case 'plan': {
      const m = material(p.mat);
      if (p.expiryRequired)
        check(
          !one("SELECT 1 FROM lots WHERE mat=? AND expiry='' AND qty>0", m.id),
          'Existem lotes sem validade.',
        );
      run(
        'INSERT OR REPLACE INTO planning VALUES(?,?,?,?,?,?)',
        m.id,
        number(p.lead, true, true),
        qty(m.unit, p.safety, true),
        qty(m.unit, p.ordered, true),
        p.expiryRequired ? 'FEFO' : pick(p.rotation, ['FIFO', 'FEFO']),
        p.expiryRequired ? 1 : 0,
      );
      break;
    }
    case 'vendor':
      run('INSERT INTO vendors VALUES(?,?)', str(p.vendor).toUpperCase(), opt(p.contact));
      break;
    case 'dock': {
      const valid = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
      check(valid(p.open) && valid(p.close), 'Horários inválidos.');
      r.saveDock({
        name: str(p.name),
        type: pick(p.type, ['MISTA', 'EXPEDICAO', 'RECEBIMENTO']),
        open_time: p.open,
        close_time: p.close,
        slot_minutes: number(p.slot, false, true),
        active: 1,
      });
      break;
    }
    case 'schedule': {
      const d = r.listDocks().find((x) => x.id === p.dock);
      check(d, 'Selecione a doca.');
      const slots = r.dockSlots(d, new Date(date(p.date) + 'T12:00:00-03:00'));
      const slot = slots.find((x) => x.start.toTimeString().slice(0, 5) === p.time);
      check(slot && !slot.past, 'Horário fora da grade da doca ou já encerrado.');
      const type = pick(p.type, ['RECEBIMENTO', 'EXPEDICAO']);
      if (type === 'RECEBIMENTO')
        check(one('SELECT 1 FROM vendors WHERE name=?', str(p.partner)), 'Cadastre o fornecedor.');
      r.saveAppointment({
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
        notes: opt(p.note),
      });
      break;
    }
    case 'stage': {
      const x = r.getAppointment(id());
      check(x);
      const next = {
        AGENDADO: ['CHEGOU', 'CANCELADO', 'NAO_COMPARECEU'],
        CHEGOU: ['EM_DOCA', 'CANCELADO'],
        EM_DOCA: ['CONCLUIDO'],
      };
      check(next[x.status]?.includes(p.status), 'Etapa inválida.');
      if (p.status === 'EM_DOCA') {
        check(
          !one("SELECT 1 FROM appointments WHERE dock_id=? AND status='EM_DOCA'", x.dock_id),
          'Doca ainda ocupada.',
        );
        run('INSERT INTO docktime VALUES(?,?)', x.id, nowISO());
      }
      if (p.status === 'CONCLUIDO' && x.type === 'RECEBIMENTO')
        check(one('SELECT 1 FROM receipts WHERE appt=?', x.id), 'Confira os itens antes de concluir.');
      r.setAppointmentStatus(x.id, p.status);
      break;
    }
    case 'receive': {
      const m = material(p.mat),
        loc = location(p.loc),
        batch = str(p.batch).toUpperCase(),
        expiry = opt(p.expiry),
        doc = str(p.doc).toUpperCase(),
        vendor = str(p.vendor);
      check(one('SELECT 1 FROM vendors WHERE name=?', vendor), 'Cadastre o fornecedor.');
      if (p.appt) {
        const x = r.getAppointment(str(p.appt));
        check(
          x?.status === 'EM_DOCA' &&
            x.type === 'RECEBIMENTO' &&
            x.partner === vendor &&
            x.document.toUpperCase() === doc,
          'Confira doca, fornecedor e documento.',
        );
      }
      if (expiry || plan(m.id).expiryRequired) check(date(expiry) >= day(), 'Validade vencida.');
      const expected = qty(m.unit, p.expected),
        actual = qty(m.unit, p.actual, true),
        damaged = qty(m.unit, p.damaged, true);
      check(
        !one('SELECT 1 FROM lots WHERE mat=? AND batch=? AND expiry<>?', m.id, batch, expiry),
        'Validade diferente da registrada no lote.',
      );
      check(damaged <= actual, 'Avaria maior que a quantidade recebida.');
      if (damaged || actual !== expected) str(p.note);
      const photo = optPhoto(p.photo);
      run(
        'INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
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
        nowISO(),
      );
      const q = rnd(actual - damaged);
      if (q) {
        deposit(m.id, loc, batch, expiry, q);
        trace(move(m.id, loc, q, doc, vendor), batch, expiry, q);
      }
      break;
    }
    case 'resolve': {
      const x = one('SELECT * FROM receipts WHERE id=? AND pending>0', id());
      check(x, 'Ocorrência já encerrada.');
      if (pick(p.result, ['Liberar', 'Devolver']) === 'Liberar') {
        check(!x.expiry || x.expiry >= day(), 'Lote vencido.');
        deposit(x.mat, x.loc, x.batch, x.expiry, x.pending, x.stamp);
        trace(move(x.mat, x.loc, x.pending, x.doc, str(p.reason)), x.batch, x.expiry, x.pending);
      }
      run(
        'UPDATE receipts SET pending=0,note=note||? WHERE id=?',
        ' • ' + p.result + ' · ' + str(p.reason),
        x.id,
      );
      break;
    }
    case 'transfer': {
      const m = material(p.mat);
      take(m, location(p.loc), qty(m.unit, p.qty), str(p.doc), str(p.reason), { to: location(p.to) });
      break;
    }
    case 'issue':
    case 'serve': {
      const it =
        a === 'serve'
          ? one(
              "SELECT i.*,r.number,r.department FROM requisition_items i JOIN requisitions r ON r.id=i.requisition_id WHERE i.id=? AND r.status='APROVADA'",
              id(),
            )
          : null;
      if (a === 'serve') check(it, 'Pedido indisponível.');
      const m = material(it?.material_id || p.mat),
        loc = location(p.loc),
        q = qty(m.unit, p.qty);
      const kind = it ? 'Pedido' : pick(p.kind, ['Consumo', 'Ferramenta', 'EPI']);
      if (kind === 'Ferramenta') check(date(p.due) >= day(), 'Prazo inválido.');
      if (kind === 'EPI') {
        str(p.ca);
        str(p.size);
      }
      if (it) check(q <= rnd(it.qty_requested - it.qty_served), 'Quantidade acima do pedido.');
      const doc = it ? 'REQ-' + it.number : str(p.os);
      take(m, loc, q, doc, str(p.reason), { issue: newId, item: it?.id, req: it?.requisition_id });
      run(
        'INSERT INTO issues VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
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
        '',
      );
      if (it) {
        run('UPDATE requisition_items SET qty_served=round(qty_served+?,3) WHERE id=?', q, it.id);
        run('UPDATE holds SET qty=max(0,round(qty-?,3)) WHERE item=?', q, it.id);
        if (r.getRequisitionItems(it.requisition_id).every((x) => x.qty_served >= x.qty_requested))
          r.setRequisitionStatus(it.requisition_id, 'ATENDIDA');
      }
      break;
    }
    case 'giveback': {
      const x = one('SELECT * FROM issues WHERE id=?', id());
      check(x);
      let q = qty(material(x.mat).unit, p.qty);
      check(q <= x.remaining, 'Saldo a devolver insuficiente.');
      const condition = pick(p.condition, ['Apto', 'Avariado']),
        loc = location(p.loc);
      const mid = condition === 'Apto' ? move(x.mat, loc, q, x.os, 'Devolução · ' + str(p.reason)) : null;
      run(
        'UPDATE issues SET remaining=round(remaining-?,3),condition=condition||? WHERE id=?',
        q,
        ' ' + q + ' ' + condition + ' ' + str(p.reason),
        id(),
      );
      for (const row of all(
        'SELECT rowid,* FROM portions WHERE issue=? AND remaining>0 ORDER BY rowid',
        x.id,
      )) {
        const n = Math.min(q, row.remaining);
        if (mid) {
          deposit(x.mat, loc, row.batch, row.expiry, n, row.entered);
          trace(mid, row.batch, row.expiry, n);
        } else
          run(
            'INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            crypto.randomUUID(),
            'INTERNO',
            'DEV-' + newId + '-' + row.rowid,
            '',
            x.mat,
            loc,
            row.batch,
            row.expiry,
            n,
            n,
            n,
            n,
            p.reason,
            '',
            nowISO(),
          );
        run('UPDATE portions SET remaining=round(remaining-?,3) WHERE rowid=?', n, row.rowid);
        q = rnd(q - n);
        if (!q) break;
      }
      break;
    }
    case 'request': {
      check(Array.isArray(p.lines) && p.lines.length && p.lines.length <= 50);
      const items = p.lines.map((x) => {
        const m = material(x.mat);
        return { material_id: m.id, qty: qty(m.unit, x.qty) };
      });
      const req = r.createRequisition({
        requester: u,
        department: str(p.dept),
        priority: pick(p.priority, ['NORMAL', 'ALTA', 'URGENTE', 'BAIXA']),
        notes: opt(p.note),
        items,
      });
      run('INSERT INTO owners VALUES(?,?)', req, u);
      break;
    }
    case 'cancel':
    case 'approve':
    case 'reserve': {
      const req = r.getRequisition(id());
      check(req && ['PENDENTE', 'APROVADA'].includes(req.status), 'Pedido encerrado.');
      if (a === 'cancel') {
        r.setRequisitionStatus(id(), 'CANCELADA');
        run(
          'DELETE FROM holds WHERE item IN (SELECT id FROM requisition_items WHERE requisition_id=?)',
          id(),
        );
        break;
      }
      if (a === 'approve') {
        check(req.status === 'PENDENTE' && req.requester !== u, 'Outro responsável deve aprovar o pedido.');
        r.setRequisitionStatus(id(), 'APROVADA');
      } else check(req.status === 'APROVADA');
      reserve(id());
      break;
    }
    case 'start':
      r.openCount(str(p.name), { street: opt(p.street), category: opt(p.category) });
      break;
    case 'count': {
      const x = one('SELECT * FROM inventory_count_items WHERE id=?', id());
      check(x);
      const n = qty(material(x.material_id).unit, p.qty, true);
      const prior = one('SELECT * FROM counted_by WHERE item=?', id());
      check(
        str(p.addressCheck).toUpperCase() ===
          one('SELECT code FROM locations WHERE id=?', x.location_id).code.toUpperCase(),
        'Endereço incorreto.',
      );
      const m = material(x.material_id);
      check([m.sku, m.barcode].includes(str(p.skuCheck)), 'SKU incorreto.');
      if (prior && prior.value !== x.expected) check(prior.actor !== u, 'Outro operador deve recontar.');
      r.setCounted(id(), n);
      run(
        'INSERT OR REPLACE INTO counted_by VALUES(?,?,?,?)',
        id(),
        u,
        n,
        Number(n === x.expected || prior?.value === n),
      );
      break;
    }
    case 'finish': {
      const items = r.getCountItems(id());
      check(r.getCount(id())?.status === 'ABERTO' && items.length);
      for (const x of items) {
        check(x.counted != null, 'Existem linhas pendentes.');
        if (x.counted === x.expected) continue;
        check(
          one('SELECT verified FROM counted_by WHERE item=?', x.id)?.verified,
          'A divergência precisa de uma recontagem independente.',
        );
        const lots = all(
          'SELECT batch,expiry,sum(qty) q FROM lots WHERE mat=? AND loc=? AND qty>0 GROUP BY batch,expiry',
          x.material_id,
          x.location_id,
        );
        check(lots.length === 1, 'Faça ajuste por lote e reconte este endereço.');
      }
      run("UPDATE inventory_counts SET status='FINALIZADO',finished_at=? WHERE id=?", nowISO(), id());
      for (const x of items)
        if (x.counted !== x.expected) {
          const lot = one('SELECT * FROM lots WHERE mat=? AND loc=? AND qty>0', x.material_id, x.location_id);
          adjustLot(
            x.material_id,
            x.location_id,
            lot.batch,
            lot.expiry,
            x.counted,
            'INV-' + id().slice(0, 8),
            str(p.reason),
          );
        }
      break;
    }
    case 'adjust': {
      const m = material(p.mat),
        expiry = opt(p.expiry);
      if (expiry || plan(m.id).expiryRequired) date(expiry);
      check(
        !one(
          'SELECT 1 FROM lots WHERE mat=? AND batch=? AND expiry<>?',
          m.id,
          str(p.batch).toUpperCase(),
          expiry,
        ),
        'Validade diferente da registrada no lote.',
      );
      adjustLot(
        m.id,
        location(p.loc),
        str(p.batch).toUpperCase(),
        expiry,
        qty(m.unit, p.qty, true),
        str(p.doc),
        str(p.reason),
      );
      break;
    }
    default:
      check(false);
  }
  run('DELETE FROM sync_outbox');
  check(
    !one(
      `SELECT 1 FROM stock_balances b WHERE abs(b.quantity-coalesce((SELECT sum(qty) FROM lots WHERE mat=b.material_id AND loc=b.location_id),0))>0.00001 OR quantity<0 LIMIT 1`,
    ),
    'Divergência entre saldo e lote. Operação revertida.',
  );
}
function optPhoto(v) {
  if (!v) return '';
  check(
    typeof v === 'string' && v.length < 500000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v),
    'Foto inválida.',
  );
  return v;
}
function signature(v) {
  check(
    typeof v === 'string' &&
      v.length > 200 &&
      v.length < 150000 &&
      /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v),
    'Assine o recebimento.',
  );
  return v;
}
export function state(user) {
  const role = user.role,
    manager = [A, S].includes(role),
    basic = role === P;
  const mats = r
    .listMaterials()
    .map((m) => ({
      ...m,
      unit_cost: manager ? m.unit_cost : undefined,
      quantity: rnd(m.quantity),
      usable: rnd(usable(m.id)),
      held: rnd(held(m.id)),
      ...plan(m.id),
    }));
  const requests = r
    .listRequisitions()
    .filter((x) => !basic || x.requester === user.login)
    .map((x) => ({
      ...x,
      items: r
        .getRequisitionItems(x.id)
        .map((i) => ({ ...i, held: one('SELECT qty FROM holds WHERE item=?', i.id)?.qty || 0 })),
    }));
  const data = {
    user,
    actions: actions(role),
    demo: getSetting('demo') === '1',
    instance: getSetting('instance'),
    day: day(),
    mats,
    requests,
    rev: one('SELECT coalesce(max(seq),0) n FROM journal').n,
  };
  if (basic) return data;
  const counts = r.listCounts().map((c) => ({
    ...c,
    items:
      c.status === 'ABERTO'
        ? r.getCountItems(c.id).map((i) => {
            const b = one('SELECT * FROM counted_by WHERE item=?', i.id);
            return {
              ...i,
              expected: undefined,
              counted: undefined,
              done: i.counted != null,
              review: !!b && !b.verified,
              actor: b?.actor,
            };
          })
        : [],
  }));
  return {
    ...data,
    counts,
    locations: r.listLocations(),
    lots: all('SELECT * FROM lots WHERE qty>0 ORDER BY entered,rowid'),
    vendors: all('SELECT * FROM vendors ORDER BY name'),
    docks: r.listDocks(),
    agenda: all(
      'SELECT a.*,d.name dock,t.started FROM appointments a JOIN docks d ON a.dock_id=d.id LEFT JOIN docktime t ON t.id=a.id ORDER BY start_at',
    ),
    receipts: all(
      'SELECT id,vendor,doc,appt,mat,loc,batch,expiry,expected,actual,damaged,pending,note,stamp,length(photo)>0 photo FROM receipts ORDER BY stamp DESC',
    ),
    issues:
      role === C
        ? []
        : all(
            'SELECT id,kind,mat,loc,qty,remaining,worker,badge,dept,os,equipment,reason,due,ca,size,stamp,actor,condition FROM issues ORDER BY stamp DESC',
          ),
    moves: r.listMovements({ limit: 500 }),
    flow: all(
      'SELECT * FROM flow WHERE mid IN (SELECT id FROM movements ORDER BY created_at DESC LIMIT 500)',
    ),
    dashboard: manager ? r.dashboard() : null,
    stats: manager
      ? all(
          "SELECT material_id mat,sum(quantity) qty FROM movements WHERE type='SAIDA' AND created_at>=? GROUP BY material_id",
          new Date(Date.now() - 30 * 86400000).toISOString(),
        )
      : [],
    users: role === A ? all('SELECT login,role,enabled FROM users') : [],
    journal: manager
      ? all('SELECT seq,actor,action,detail,stamp FROM journal ORDER BY seq DESC LIMIT 300')
      : [],
  };
}
