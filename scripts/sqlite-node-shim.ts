import { DatabaseSync } from 'node:sqlite';
const fix = (p: unknown[]) => p.map((x) => (x === undefined ? null : x));
export async function openDatabaseAsync() {}
export function openDatabaseSync(_name: string) {
  const d = new DatabaseSync(':memory:');
  return {
    execSync: (s: string) => d.exec(s),
    runSync: (s: string, ...p: unknown[]) => d.prepare(s).run(...(fix(p) as never[])),
    getFirstSync: (s: string, ...p: unknown[]) => d.prepare(s).get(...(fix(p) as never[])) ?? null,
    getAllSync: (s: string, ...p: unknown[]) => d.prepare(s).all(...(fix(p) as never[])),
    withTransactionSync: (fn: () => void) => { d.exec('BEGIN'); try { fn(); d.exec('COMMIT'); } catch (e) { d.exec('ROLLBACK'); throw e; } },
  };
}
