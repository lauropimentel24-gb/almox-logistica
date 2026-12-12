import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
export const root = resolve(process.env.ALMOX_DIR || 'dados');
mkdirSync(root, { recursive: true, mode: 0o700 });
export function pathFor(org) {
  if (!/^[a-z0-9][a-z0-9_-]{1,35}$/.test(org)) throw Error('Empresa inválida');
  return resolve(root, org + '.sqlite');
}
const pool = new Map();
let active;
export function select(org, create = false) {
  const path = pathFor(org);
  if (!pool.has(org)) {
    if (!create && !existsSync(path)) return false;
    const db = new DatabaseSync(path);
    db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000');
    pool.set(org, db);
  }
  active = pool.get(org);
  return true;
}
export const exec = (s) => active.exec(s);
export const run = (s, ...p) => active.prepare(s).run(...p.map((v) => v ?? null));
export const one = (s, ...p) => active.prepare(s).get(...p) ?? null;
export const all = (s, ...p) => active.prepare(s).all(...p);
let depth = 0;
export function tx(fn) {
  const name = 's' + depth++;
  try {
    exec('SAVEPOINT ' + name);
    try {
      const out = fn();
      exec('RELEASE ' + name);
      return out;
    } catch (e) {
      exec('ROLLBACK TO ' + name + '; RELEASE ' + name);
      throw e;
    }
  } finally {
    depth--;
  }
}
export function openDatabaseSync() {
  return { execSync: exec, runSync: run, getFirstSync: one, getAllSync: all, withTransactionSync: tx };
}
export async function openDatabaseAsync() {}
