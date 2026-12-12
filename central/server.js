import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import {
  randomBytes,
  createHash,
  scryptSync,
  scrypt,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
} from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { select, one, run, tx, pathFor, root } from './sqlite.js';
import { setup } from './schema.js';
import { operate, state, actions, check, str } from './operations.js';
import { openDb, getSetting } from '../src/db/database';
import { BusinessError } from '../src/db/repo';
process.env.TZ = 'America/Fortaleza';
process.umask(0o077);
await openDb();
const dir = dirname(fileURLToPath(import.meta.url));
const [mode, org, filename] = process.argv.slice(2);
const rand = () => randomBytes(24).toString('hex');
const hash = (x) => createHash('sha256').update(x).digest('hex');
const options = { N: 32768, r: 8, p: 3, maxmem: 67108864 };
async function derive(password, salt) {
  return (await promisify(scrypt)(password, salt, 32, options)).toString('hex');
}
function addUser(login, role, digest) {
  check(/^[a-z0-9._-]{3,40}$/.test(login), 'Use de 3 a 40 letras simples, números, ponto ou traço.');
  run('INSERT INTO users(login,role,pass) VALUES(?,?,?)', login, role, digest);
}
if (['init', 'demo'].includes(mode)) {
  if (
    process.env.ALMOX_PASS &&
    (process.env.ALMOX_PASS.trim() !== process.env.ALMOX_PASS ||
      process.env.ALMOX_PASS.length < 12 ||
      process.env.ALMOX_PASS.length > 128)
  )
    throw Error('Senha inicial inválida.');
  if (existsSync(pathFor(org))) throw Error('Empresa já existente.');
  select(org, true);
  setup(mode === 'demo');
  const pass = process.env.ALMOX_PASS || randomBytes(15).toString('base64url');
  const salt = rand();
  check(pass.length >= 12);
  addUser('admin', 'Administrador', salt + ':' + (await derive(pass, salt)));
  console.log('Empresa', org, '· usuário admin', process.env.ALMOX_PASS ? '' : '· senha ' + pass);
  process.exit();
}
if (mode === 'add-admin') {
  if (!select(org) || !filename) throw Error('Informe empresa existente e novo login.');
  const salt = rand(),
    pass = randomBytes(15).toString('base64url');
  addUser(filename, 'Administrador', salt + ':' + (await derive(pass, salt)));
  run(
    'INSERT INTO journal(token,actor,action,detail,stamp) VALUES(?,?,?,?,?)',
    rand(),
    'console',
    'add-admin',
    JSON.stringify({ login: filename }),
    new Date().toISOString(),
  );
  console.log('Empresa', org, '· usuário', filename, '· senha', pass);
  process.exit();
}
if (['backup', 'restore'].includes(mode)) {
  const path = pathFor(org),
    pw = process.env.ALMOX_BACKUP_KEY;
  if (!filename || !pw || pw.length < 16)
    throw Error('Informe o arquivo e ALMOX_BACKUP_KEY de pelo menos 16 caracteres.');
  const key = (salt) => scryptSync(pw, salt, 32, options);
  if (mode === 'backup') {
    if (!existsSync(path)) throw Error('Base inexistente');
    const db = new DatabaseSync(path),
      tmp = resolve(root, rand() + '.tmp');
    try {
      db.prepare('VACUUM INTO ?').run(tmp);
      const salt = randomBytes(16),
        iv = randomBytes(12),
        c = createCipheriv('aes-256-gcm', key(salt), iv);
      const body = Buffer.concat([c.update(readFileSync(tmp)), c.final()]);
      writeFileSync(filename, Buffer.concat([salt, iv, c.getAuthTag(), body]), { flag: 'wx' });
    } finally {
      db.close();
      if (existsSync(tmp)) unlinkSync(tmp);
    }
  } else {
    if (existsSync(path)) throw Error('Escolha uma empresa nova.');
    const b = readFileSync(filename),
      d = createDecipheriv('aes-256-gcm', key(b.subarray(0, 16)), b.subarray(16, 28));
    d.setAuthTag(b.subarray(28, 44));
    const bytes = Buffer.concat([d.update(b.subarray(44)), d.final()]);
    writeFileSync(path, bytes, { flag: 'wx' });
    const db = new DatabaseSync(path);
    try {
      check(
        db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok' &&
          !db.prepare('PRAGMA foreign_key_check').get(),
      );
      db.prepare("UPDATE settings SET value=? WHERE key='instance'").run(rand());
      console.log(db.prepare('SELECT count(*) movimentos FROM movements').get());
    } catch (e) {
      db.close();
      unlinkSync(path);
      throw e;
    }
    db.close();
  }
  console.log('OK', mode);
  process.exit();
}
const port = Number(process.env.PORT || 4173);
const allowed = process.env.ALMOX_ORIGIN || 'http://127.0.0.1:' + port;
const sessions = new Map(),
  tries = new Map();
const cookie = '; HttpOnly; SameSite=Strict; Path=/' + (allowed.startsWith('https:') ? '; Secure' : '');
const types = {
  '/': 'text/html; charset=utf-8',
  '/app.js': 'text/javascript',
  '/sw.js': 'text/javascript',
  '/style.css': 'text/css',
  '/app.webmanifest': 'application/manifest+json',
  '/icon.svg': 'image/svg+xml',
};
const age = 8 * 3600e3;
setInterval(() => {
  for (const map of [sessions, tries]) for (const [key, v] of map) if (v.until < Date.now()) map.delete(key);
}, 60000).unref();
createServer(async (req, res) => {
  const send = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(obj));
  };
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:",
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    if (req.method === 'GET' && Object.hasOwn(types, req.url)) {
      const data = readFileSync(resolve(dir, 'public', req.url === '/' ? 'index.html' : req.url.slice(1)));
      res.writeHead(200, { 'Content-Type': types[req.url] });
      return res.end(data);
    }
    if (
      req.method !== 'POST' ||
      req.url !== '/api' ||
      req.headers.origin !== allowed ||
      req.headers['content-type'] !== 'application/json'
    )
      return send(403, { error: 'Origem não autorizada.' });
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 800000) return send(413, { error: 'Arquivo muito grande.' });
      chunks.push(chunk);
    }
    const { a, p = {}, token, instance, actor } = JSON.parse(Buffer.concat(chunks).toString());
    const key = hash((req.headers.cookie || '').match(/(?:^|; )almox=([a-f0-9]{48})/)?.[1] || '');
    if (a === 'login') {
      const org = str(p.org).toLowerCase(),
        login = str(p.login).toLowerCase();
      const k = org + '|' + login;
      for (const [name, limit] of [
        [k, 8],
        ['addr:' + req.socket.remoteAddress, 80],
      ]) {
        const x = tries.get(name) || { n: 0, until: Date.now() + 60000 };
        if (x.until <= Date.now()) {
          x.n = 0;
          x.until = Date.now() + 60000;
        }
        tries.set(name, x);
        if (++x.n > limit) return send(429, { error: 'Aguarde um minuto antes de tentar de novo.' });
      }
      const user =
        /^[a-z0-9][a-z0-9_-]{1,35}$/.test(org) &&
        select(org) &&
        one('SELECT * FROM users WHERE login=? AND enabled=1', login);
      const [salt, expected] = (user?.pass || rand() + ':' + '0'.repeat(64)).split(':');
      const digest = await derive(str(p.password, false, 128), salt);
      if (!timingSafeEqual(Buffer.from(digest), Buffer.from(expected)) || !user)
        return send(401, { error: 'Empresa, usuário ou senha inválidos.' });
      tries.delete(k);
      sessions.delete(key);
      const sid = rand();
      sessions.set(hash(sid), { org, login, until: Date.now() + age });
      res.setHeader('Set-Cookie', 'almox=' + sid + cookie);
      return send(200, { ok: true });
    }
    if (a === 'logout') {
      sessions.delete(key);
      res.setHeader('Set-Cookie', 'almox=; Max-Age=0' + cookie);
      return send(200, { ok: true });
    }
    let digest;
    const s = sessions.get(key);
    if (!s || s.until < Date.now()) return send(401, { error: 'Entre novamente.' });
    if (a === 'user') {
      select(s.org);
      if (!one("SELECT 1 FROM users WHERE login=? AND role='Administrador' AND enabled=1", s.login))
        return send(403, { error: 'Acesso negado.' });
      const pass = str(p.password, false, 128);
      check(pass.length >= 12, 'Use pelo menos 12 caracteres.');
      const salt = rand();
      digest = salt + ':' + (await derive(pass, salt));
    }
    // Seleção e operações síncronas, sem trocar de conexão durante a transação.
    select(s.org);
    const user = one('SELECT login,role FROM users WHERE login=? AND enabled=1', s.login);
    if (!user || !sessions.has(key)) return send(401, { error: 'Sessão encerrada.' });
    if (a === 'state') return send(200, { ...state(user), org: s.org });
    if (actor !== user.login) return send(401, { error: 'Conta alterada. Entre novamente.' });
    if (a === 'proof' && ['Administrador', 'Supervisor', 'Almoxarife', 'Conferente'].includes(user.role)) {
      if (p.kind === 'photo') return send(200, one('SELECT photo image FROM receipts WHERE id=?', str(p.id)));
      if (user.role !== 'Conferente')
        return send(200, one('SELECT signed image FROM issues WHERE id=?', str(p.id)));
    }
    if (!actions(user.role).includes(a)) return send(403, { error: 'Perfil sem permissão.' });
    check(instance === getSetting('instance'), 'Base alterada. Confira a empresa.');
    check(typeof token === 'string' && /^[a-z0-9-]{20,64}$/i.test(token));
    const keyOp = hash(s.login + ':' + token);
    tx(() => {
      if (one('SELECT 1 FROM journal WHERE token=?', keyOp)) return;
      operate(a, p, user, (login, role) => addUser(login, role, digest));
      const detail = { ...p };
      for (const fld of ['password', 'photo', 'signed']) delete detail[fld];
      run(
        'INSERT INTO journal(token,actor,action,detail,stamp) VALUES(?,?,?,?,?)',
        keyOp,
        user.login,
        a,
        JSON.stringify(detail),
        new Date().toISOString(),
      );
    });
    return send(200, { ok: true });
  } catch (e) {
    if (e instanceof BusinessError) return send(409, { error: e.message });
    if (e.message?.includes('UNIQUE constraint'))
      return send(409, { error: 'Registro duplicado. Confira cadastro, documento e lote.' });
    console.error(e.name, e.code || 'formato');
    return send(400, { error: 'Não foi possível processar. Revise os campos.' });
  }
}).listen(port, process.env.HOST || '127.0.0.1', () => console.log('Almox Central', allowed));
