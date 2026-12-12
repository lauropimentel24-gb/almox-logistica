// Renderiza index.html quadro a quadro (window.seek) e gera MP4 com ffmpeg.
// Uso: node render.mjs            -> almox-venda-1080x1920.mp4
//      node render.mjs --frames 2,6,13,19.5,27,35,41   -> só PNGs de revisão em review/
//      node render.mjs --in central.html --out almox-central-1080x1920.mp4   -> vídeo da Central
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FPS = 30;
const W = 1080, H = 1920;
const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const framesArg = opt('--frames', null);
const input = opt('--in', 'index.html');

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.resolve(input)).href + '?render', { waitUntil: 'load' });
await page.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => (i.onload = r))))));
const duration = await page.evaluate(() => window.DURATION);
const sfx = await page.evaluate(() => window.SFX || null);
if (sfx && !framesArg) fs.writeFileSync(opt('--out', 'saida.mp4').replace(/\.mp4$/, '.sfx.json'), JSON.stringify({ duration, sfx }));
const errs = []; page.on('pageerror', (e) => errs.push(e.message));

if (framesArg) {
  fs.mkdirSync('review', { recursive: true });
  for (const s of framesArg.split(',').map(Number)) {
    await page.evaluate((x) => window.seek(x), s);
    await page.screenshot({ path: `review/${path.parse(input).name}-t${String(s).replace('.', '_')}.png` });
    console.log('review', s);
  }
} else {
  const out = opt('--out', `almox-venda-${W}x${H}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '18', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const total = Math.round(duration * FPS);
  for (let i = 0; i <= total; i++) {
    await page.evaluate((x) => window.seek(x), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`quadro ${i}/${total}`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log('ok', out);
}
await browser.close();
