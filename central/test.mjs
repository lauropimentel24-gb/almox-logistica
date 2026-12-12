import { spawn, execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
const password = randomUUID(),
  root = mkdtempSync(tmpdir() + '/almox-'),
  port = String(20000 + Math.floor(Math.random() * 30000)),
  origin = 'http://127.0.0.1:' + port;
const env = {
  ...process.env,
  HOST: '127.0.0.1',
  ALMOX_ORIGIN: origin,
  PORT: port,
  ALMOX_DIR: root,
  ALMOX_PASS: password,
  ALMOX_BACKUP_KEY: randomUUID(),
};
const cli = (...args) => execFileSync(process.execPath, ['almox.mjs', ...args], { env, stdio: 'pipe' });
let server,
  n = 0;
try {
  cli('init', 'qa');
  cli('init', 'outra');
  server = spawn(process.execPath, ['almox.mjs'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  await once(server.stdout, 'data');
  const client = async (login, org = 'qa') => {
    let cookie = '',
      instance = '';
    const send = async (a, p = {}, code = 200, token = randomUUID(), o = origin) => {
      const res = await fetch(origin + '/api', {
        method: 'POST',
        headers: { cookie, origin: o, 'Content-Type': 'application/json' },
        body: JSON.stringify({ a, p, token, instance, actor: login }),
      });
      cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      const data = await res.json();
      assert.equal(res.status, code, a + ' ' + JSON.stringify(data).slice(0, 150));
      n++;
      if (a === 'state' && code === 200) instance = data.instance;
      return data;
    };
    await send('state', {}, 401);
    await send('login', { login, password, org });
    await send('state');
    return send;
  };
  const admin = await client('admin'),
    other = await client('admin', 'outra');
  for (const [login, role] of [
    ['sol', 'Solicitante'],
    ['conf', 'Conferente'],
    ['alm', 'Almoxarife'],
    ['sup', 'Supervisor'],
  ])
    await admin('user', { login, role, password });
  const sol = await client('sol'),
    conf = await client('conf'),
    alm = await client('alm'),
    sup = await client('sup');
  await sol('adjust', {}, 403);
  await sol('user', {}, 403);
  await conf('approve', {}, 403);
  await alm('finish', {}, 403);
  await admin('state', {}, 403, randomUUID(), 'https://invalid.example');
  await admin('location', { street: 'A', shelf: '1', position: '1' });
  await admin('location', { street: 'B', shelf: '1', position: '2' });
  const [loc, to] = (await admin('state')).locations.map((x) => x.id);
  const base = {
    sku: 'TEST1',
    name: 'Luva',
    unit: 'PR',
    category: 'EPI',
    min: 3,
    max: 80,
    cost: 10,
    loc,
    expiryRequired: true,
  };
  await alm('material', base);
  await admin('material', { ...base, sku: 'TEST2', unit: 'KG', name: 'Peso', expiryRequired: false });
  const state = await admin('state'),
    mat = state.mats[0].id,
    kg = state.mats[1].id;
  assert.equal((await other('state')).mats.length, 0);
  assert.equal((await sol('state')).mats[0].unit_cost, undefined);
  assert.equal((await sol('state')).issues, undefined);
  assert.equal((await conf('state')).journal.length, 0);
  console.log('OK · perfis, origem, isolamento');
  await alm('vendor', { vendor: 'TESTE' });
  await admin('dock', { name: 'Principal', type: 'MISTA', slot: 60, open: '07:00', close: '18:00' });
  const dock = (await admin('state')).docks[0].id;
  const ag = {
    dock,
    type: 'RECEBIMENTO',
    date: '2098-08-01',
    time: '09:00',
    partner: 'TESTE',
    doc: 'NF1',
    volumes: 100,
  };
  await conf('schedule', ag);
  await conf('schedule', ag, 409);
  const appt = (await conf('state')).agenda[0].id;
  for (const status of ['CHEGOU', 'EM_DOCA']) await conf('stage', { id: appt, status });
  await conf('stage', { id: appt, status: 'CONCLUIDO' }, 409);
  const rec = {
    mat,
    loc,
    appt,
    vendor: 'TESTE',
    doc: 'NF1',
    batch: 'L1',
    expiry: '2099-02-01',
    expected: 100,
    actual: 98,
    damaged: 3,
    note: '2 faltas e 3 avarias',
  };
  await conf('receive', { ...rec, actual: 1.5 }, 409);
  await conf('receive', { ...rec, expiry: '2000-01-01' }, 409);
  const token = randomUUID();
  await conf('receive', rec, 200, token);
  await conf('receive', rec, 200, token);
  await conf('receive', rec, 409);
  await conf('stage', { id: appt, status: 'CONCLUIDO' });
  const stock = async () => (await admin('state')).mats[0].quantity;
  assert.equal(await stock(), 95);
  const receipt = (await admin('state')).receipts[0];
  assert.equal(receipt.pending, 3);
  await sup('resolve', { id: receipt.id, result: 'Devolver', reason: 'avaria' });
  await conf('receive', {
    ...rec,
    appt: '',
    doc: 'NF2',
    batch: 'L2',
    expiry: '2098-12-01',
    expected: 5,
    actual: 5,
    damaged: 0,
  });
  assert.equal(await stock(), 100);
  console.log('OK · doca, NF, prazos, duplicidade, 100 previstos / 98 físicos / 95 livres');
  const req = { dept: 'Oficina', priority: 'NORMAL', lines: [{ mat, qty: 8 }] };
  await sol('request', req);
  const id = (await sol('state')).requests[0].id;
  await sup('approve', { id });
  assert.equal((await admin('state')).mats[0].held, 8);
  const issue = {
    kind: 'EPI',
    mat,
    loc,
    qty: 93,
    worker: 'João',
    badge: '123',
    dept: 'Produção',
    os: 'OS1',
    ca: '1234',
    size: 'M',
    reason: 'Troca',
    signed: 'data:image/png;base64,' + 'a'.repeat(240),
  };
  await alm('issue', issue, 409);
  await alm('serve', { ...issue, id: (await admin('state')).requests[0].items[0].id, qty: 3 });
  const partial = await admin('state');
  assert.equal(partial.mats[0].held, 5);
  assert.equal(partial.flow.at(-1).batch, 'L2');
  await alm('serve', { ...issue, id: partial.requests[0].items[0].id, qty: 5 });
  assert.equal((await admin('state')).requests[0].status, 'ATENDIDA');
  await alm('issue', { ...issue, qty: 2 });
  await alm('issue', { ...issue, kind: 'Ferramenta', qty: 1, due: '2099-01-01' });
  const tool = (await alm('state')).issues.find((x) => x.kind === 'Ferramenta');
  await alm('giveback', { id: tool.id, loc, qty: 1, reason: 'fim', condition: 'Apto' });
  await alm('giveback', { id: tool.id, loc, qty: 1, reason: 'fim', condition: 'Apto' }, 409);
  assert.equal(await stock(), 90);
  await alm('transfer', { mat, loc, to, qty: 10, doc: 'TR', reason: 'Separar' });
  assert.equal(await stock(), 90);
  console.log('OK · reserva, FEFO, pedido parcial, entrega, empréstimo, devolução e transferência');
  await alm('start', { name: 'Rua B', street: 'B' });
  const c = (await admin('state')).counts[0];
  const line = c.items[0].id;
  await conf('count', { id: line, addressCheck: 'A-01-01', skuCheck: 'TEST1', qty: 9 }, 409);
  await conf('count', { id: line, addressCheck: 'B-01-02', skuCheck: 'TEST1', qty: 9 });
  await alm('transfer', { mat, loc, to, qty: 5, doc: 'TR2', reason: 'Separar' });
  await sup('finish', { id: c.id, reason: 'Conferido' }, 409);
  assert.equal(await stock(), 90);
  await conf('count', { id: line, addressCheck: 'B-01-02', skuCheck: 'TEST1', qty: 14 });
  await conf('count', { id: line, addressCheck: 'B-01-02', skuCheck: 'TEST1', qty: 14 }, 409);
  await sup('finish', { id: c.id, reason: 'Conferido' }, 409);
  await alm('count', { id: line, addressCheck: 'B-01-02', skuCheck: 'TEST1', qty: 14 });
  await sup('finish', { id: c.id, reason: 'Conferido' });
  await sup('finish', { id: c.id, reason: 'Conferido' }, 409);
  assert.equal(await stock(), 89);
  await sup('plan', { mat, lead: 5, safety: 5, ordered: 10, rotation: 'FEFO', expiryRequired: true });
  await sup('adjust', { mat: kg, loc, batch: 'PESO', qty: '0,3', doc: 'INICIAL', reason: 'Abrir' });
  for (const qty of ['0,1', '0,2']) await alm('issue', { ...issue, mat: kg, qty, kind: 'Consumo' });
  assert.equal((await admin('state')).mats[1].quantity, 0);
  console.log('OK · inventário concorrente, revisão independente e peso decimal');
  await sup('adjust', { mat: kg, loc, batch: 'PESO', qty: 1, doc: 'UM', reason: 'Teste simultâneo' });
  const concurrent = await Promise.all(
    [admin, alm].map(async (send) => {
      try {
        await send('issue', { ...issue, kind: 'Consumo', mat: kg, qty: 1 });
        return 'ok';
      } catch (e) {
        if (e.actual === 409 && e.message.includes('indisponível')) {
          n++;
          return 'conflito';
        }
        throw e;
      }
    }),
  );
  assert.deepEqual(concurrent.sort(), ['conflito', 'ok']);
  assert.equal((await admin('state')).mats[1].quantity, 0);
  console.log('OK · duas retiradas simultâneas, uma confirmada e outra bloqueada');
  await admin('disable', { id: 'sol' });
  await sol('state', {}, 401);
  await conf('logout');
  await conf('state', {}, 401);
  const backup = root + '/teste.bak';
  cli('backup', 'qa', backup);
  cli('restore', 'copia', backup);
  assert.throws(() => cli('restore', 'qa', backup));
  const copy = await client('admin', 'copia');
  const orig = await admin('state'),
    restored = await copy('state');
  for (const prop of ['mats', 'lots', 'moves', 'receipts', 'requests', 'journal'])
    assert.deepEqual(restored[prop], orig[prop]);
  assert.notEqual(restored.instance, orig.instance);
  const db = new DatabaseSync(root + '/qa.sqlite', { readOnly: true });
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  db.close();
  console.log('OK · revogação, logout, backup e restauração em outra base');
  console.log(n, 'respostas HTTP verificadas');
} finally {
  if (server) {
    server.kill();
    await once(server, 'exit');
  }
  await delay(100);
  rmSync(root, { recursive: true, force: true });
}
