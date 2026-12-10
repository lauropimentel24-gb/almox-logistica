// Captura telas reais do app (versão web servida em http://localhost:8090) em 3x.
import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = process.env.APP_URL ?? 'http://localhost:8090';
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function click(re, nth = 0) {
  const ok = await page.evaluate(
    (src, nth) => {
      const rx = new RegExp(src);
      const els = [...document.querySelectorAll('div,span,a,button')].filter((e) => {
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
  await wait(700);
}
const shot = async (name) => {
  await wait(500);
  await page.screenshot({ path: `shots/${name}.png` });
  console.log('ok', name);
};

const home = async () => {
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await wait(2500);
};
await home();
// primeiro uso: tutorial
await shot('10-tutorial-1');
await click(/^Próximo$/);
await click(/^Próximo$/);
await shot('11-tutorial-3');
await click(/^Próximo$/);
await click(/^Próximo$/);
await shot('12-tutorial-5');
await click(/^Pular$/);
await shot('00-inicio');
await click(/^Resumo do dia$/);
await shot('01-painel');
await home();

await click(/^Materiais$/, 0);
await shot('02-materiais');
await click(/^Botina de segurança/);
await shot('03-material-detalhe');
await home();
await click(/^Chegou material$/);
await shot('13-entrada');
await home();

await click(/^Agenda$/);
await shot('04-agenda');
await click(/^Agendar$/);
await click(/^Qui \d+/);
await click(/^07:00$/);
await page.focus('input:not([placeholder])').catch(() => {});
const inputs = await page.$$('input');
// primeiro campo de texto vazio após as janelas = Fornecedor
for (const i of inputs) {
  const ph = await i.evaluate((e) => e.placeholder);
  if (!ph) {
    await i.type('Distribuidora Paraná EPI');
    break;
  }
}
await page.evaluate(() => window.scrollTo(0, 0));
await shot('05-agendamento');

await page.goto(URL, { waitUntil: 'networkidle0' });
await wait(2500);
await click(/^Pedidos de material$/);
await shot('06-requisicoes');
await click(/^REQ-1001$/);
await shot('07-requisicao');

await page.goto(URL, { waitUntil: 'networkidle0' });
await wait(2500);
await click(/precisam de reposição$/);
await shot('08-alertas');

await page.goto(URL, { waitUntil: 'networkidle0' });
await wait(2500);
await click(/^Contar estoque$/);
await click(/^Inventário cíclico rua C$/);
await shot('09-inventario');

await browser.close();
