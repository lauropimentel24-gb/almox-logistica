const enc = new TextEncoder(),
  dec = new TextDecoder();
let db, key, name;
export async function unlock(credentials) {
  name = JSON.stringify([credentials.org, credentials.login]);
  const base = await crypto.subtle.importKey('raw', enc.encode(credentials.password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: enc.encode('almox-2:' + name), iterations: 600000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  db = await new Promise((ok, no) => {
    const r = indexedDB.open('almox2', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('vault');
    r.onsuccess = () => ok(r.result);
    r.onerror = no;
  });
}
function store(method, v) {
  return new Promise((ok, no) => {
    const t = db.transaction('vault', 'readwrite'),
      s = t.objectStore('vault'),
      r = method === 'put' ? s.put(v, name) : s[method](name);
    t.oncomplete = () => ok(r.result);
    t.onabort = () => no(Error('Não foi possível salvar no aparelho.'));
  });
}
export async function read() {
  const obj = await store('get');
  if (!obj) return null;
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: obj.iv }, key, obj.data)));
}
export async function save(state, queue, until) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(JSON.stringify({ state, queue, until })),
  );
  await store('put', { iv, data });
}
export async function clear() {
  await store('delete');
  key = null;
}
