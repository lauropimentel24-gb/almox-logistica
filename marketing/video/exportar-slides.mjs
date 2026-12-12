// Gera docs/treinamento/slides.pdf (e prévias PNG com --previas) a partir de slides.html.
// Uso, dentro de marketing/video:  node exportar-slides.mjs --previas
// Central:  node exportar-slides.mjs --nome central --previas  -> docs/treinamento/central.pdf
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const dir = path.resolve('../../docs/treinamento');
const argv = process.argv;
const nome = argv.includes('--nome') ? argv[argv.indexOf('--nome') + 1] : 'slides';
const previas = nome === 'slides' ? 'previas' : `previas-${nome}`;
const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--allow-file-access-from-files'] });
const p = await b.newPage();
await p.setViewport({ width: 1920, height: 1080 });
await p.goto(pathToFileURL(path.join(dir, `${nome}.html`)).href, { waitUntil: 'load' });
await p.pdf({ path: path.join(dir, `${nome}.pdf`), width: '1920px', height: '1080px', printBackground: true });
if (process.argv.includes('--previas')) {
  fs.mkdirSync(path.join(dir, previas), { recursive: true });
  const els = await p.$$('.slide');
  for (let i = 0; i < els.length; i++) {
    await els[i].screenshot({ path: path.join(dir, previas, `slide-${String(i + 1).padStart(2, '0')}.png`) });
  }
}
await b.close();
console.log(`ok ${nome}.pdf`);
