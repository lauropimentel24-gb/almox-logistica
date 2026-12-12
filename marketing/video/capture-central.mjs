// Captura telas reais do Almox Central (demo local) em 3x para o vídeo e os slides.
// Antes, numa pasta de dados descartável, dentro de central/:
//   $env:ALMOX_DIR = "C:\temp\almox-demo"; $env:ALMOX_PASS = "uma-senha-de-teste"
//   node almox.mjs demo demo ; node almox.mjs
// Depois, aqui:  $env:ALMOX_PASS = "a-mesma-senha"; node capture-central.mjs
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.APP_URL ?? 'http://127.0.0.1:4173';
const PASS = process.env.ALMOX_PASS;
if (!PASS) throw new Error('Defina ALMOX_PASS com a senha do admin da demo.');
const only = process.argv[2]; // opcional: captura só uma tela pelo nome
fs.mkdirSync('shots-central', { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function click(re, nth = 0) {
  const ok = await page.evaluate(
    (src, nth) => {
      const rx = new RegExp(src);
      const els = [...document.querySelectorAll('a,button,[role=button],div,span,h3,b,strong,td,li')].filter((e) => {
        const t = (e.innerText || '').trim();
        if (!rx.test(t)) return false;
        return ![...e.children].some((c) => rx.test((c.innerText || '').trim()));
      });
      const el = els.filter((e) => e.getBoundingClientRect().width > 0)[nth];
      if (!el) return false;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      window.__pt = [r.x + r.width / 2, r.y + r.height / 2];
      return true;
    },
    re.source,
    nth,
  );
  if (!ok) throw new Error('não achei ' + re);
  const [x, y] = await page.evaluate(() => window.__pt);
  await page.mouse.click(x, y);
  await wait(900);
}
async function act(a) {
  await page.evaluate((a) => document.querySelector(`[data-act="${a}"]`).click(), a);
  await wait(900);
}
async function fill(values) {
  // values: { name: 'texto' } ; para <select>, escolhe a opção cujo texto contém o valor
  for (const [name, v] of Object.entries(values)) {
    const ok = await page.evaluate((name, v) => {
      const root = document.querySelector('dialog[open]') || document;
      const el = root.querySelector(`[name="${name}"]`);
      if (!el || el.offsetParent === null) return false;
      if (el.tagName === 'SELECT') {
        const o = [...el.options].find((o) => o.text.includes(v));
        if (!o) return false;
        el.value = o.value;
      } else el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }, name, v);
    if (!ok) console.log('  campo ausente:', name);
    await wait(250);
  }
}
async function sign() {
  const box = await page.evaluate(() => {
    const c = (document.querySelector('dialog[open]') || document).querySelector('canvas');
    c.scrollIntoView({ block: 'center' });
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });
  await wait(300);
  // rubrica: laçadas que avançam para a direita, como uma assinatura cursiva
  const pts = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    const a = t * Math.PI * 2 * 5.5;
    const x = 0.1 + 0.62 * t + 0.035 * Math.cos(a);
    const y = 0.52 - (0.12 + 0.1 * Math.abs(Math.sin(t * 7))) * Math.sin(a) * (0.6 + 0.4 * Math.sin(t * 3)) + 0.08 * t;
    pts.push([box.x + box.w * x, box.y + box.h * y]);
  }
  pts.push([box.x + box.w * 0.78, box.y + box.h * 0.5], [box.x + box.w * 0.9, box.y + box.h * 0.38]);
  await page.mouse.move(...pts[0]);
  await page.mouse.down();
  for (const p of pts) await page.mouse.move(...p, { steps: 2 });
  await page.mouse.up();
  await wait(300);
}
const scrollDialog = (y) => page.evaluate((y) => {
  const d = document.querySelector('dialog[open]');
  const el = d ? [d, ...d.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 20) : null;
  (el || document.scrollingElement).scrollTo(0, y);
}, y);
const submit = () => page.evaluate(() => (document.querySelector('dialog[open]') || document).querySelector('form button.primary, form button:not([type=button])').click());
const top = () => page.evaluate(() => window.scrollTo(0, 0));
const shot = async (name) => {
  await wait(600);
  await page.screenshot({ path: `shots-central/${name}.png` });
  console.log('ok', name);
};
async function menu(re) {
  await top();
  await click(/^Menu$/);
  await click(re);
  await top();
}

await page.goto(URL, { waitUntil: 'networkidle0' });
await wait(800);
await shot('00-login');
const inputs = await page.$$('input');
await inputs[0].type(process.env.ALMOX_EMPRESA ?? 'demo');
await inputs[1].type('admin');
await inputs[2].type(PASS);
await click(/^Entrar$/);
await page.waitForFunction(() => /Olá,/.test(document.body.innerText), { timeout: 60000 });
await wait(800);

const steps = {
  '01-inicio': async () => act('go:home'),
  '02-materiais': async () => act('go:stock'),
  '04-recebimento': async () => {
    await act('go:home');
    await act('form:receive');
    await fill({ vendor: 'Distribuidora Paraná', doc: 'NF 45872', mat: 'EPI-005', loc: 'A-02-02', batch: 'L2612-07', expected: '100', actual: '98', damaged: '3', note: '2 pares faltando na carga' });
    await scrollDialog(260);
  },
  '04b-recebimento-ok': async () => { await submit(); await wait(1500); },
  '05-recebimentos': async () => act('go:receive'),
  '07-retirar': async () => {
    await act('go:home');
    await act('form:issue');
    await fill({ mat: 'EPI-005', kind: 'EPI' });
    await fill({ loc: 'A-02-02', qty: '2', ca: '40377', size: '42', dept: 'Manutenção', os: 'OS 3318', worker: 'Carlos Souza', badge: '1042', reason: 'Troca por desgaste' });
    await sign();
  },
  '07b-retirar-ok': async () => { await submit(); await wait(1500); },
  '06-epis': async () => act('go:issues'),
  '03-material': async () => { await act('go:stock'); await click(/^Botina de segurança nº 42$/); await top(); },
  '08-pedidos': async () => act('go:orders'),
  '09-inventario': async () => act('go:inventory'),
  '10-agenda': async () => act('go:agenda'),
  '11-armazem3d': async () => { await act('go:map'); await wait(2000); },
  '12-indicadores': async () => act('go:reports'),
  '13-menu': async () => { await act('go:home'); await act('menu'); },
};
for (const [name, go] of Object.entries(steps)) {
  if (only && only !== name) continue;
  try {
    await go();
    if (!name.includes('-ok')) await shot(name);
    else console.log('feito', name, await page.evaluate(() => (document.querySelector('.toast, [role=status], .error, .msg')?.innerText || '').slice(0, 120)));
  } catch (e) {
    console.log('falhou', name, e.message);
  }
}
await browser.close();
