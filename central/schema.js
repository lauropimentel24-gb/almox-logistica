import { exec, tx } from './sqlite.js';
import { migrate, setSetting } from '../src/db/database';
import { seedDatabase } from '../src/db/seed';
export function setup(demo) {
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
    setSetting('demo', demo ? '1' : '0');
    if (demo) {
      seedDatabase(true);
      exec(`INSERT INTO lots SELECT lower(hex(randomblob(16))),material_id,location_id,'INICIAL','',updated_at,quantity FROM stock_balances WHERE quantity>0;
 INSERT OR IGNORE INTO vendors SELECT DISTINCT partner,'' FROM appointments WHERE type='RECEBIMENTO';
 INSERT INTO holds SELECT i.id,0 FROM requisition_items i JOIN requisitions r ON r.id=i.requisition_id WHERE r.status='APROVADA';`);
    }
    setSetting('instance', crypto.randomUUID());
  });
}
