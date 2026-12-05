// Membuat ikon aplikasi ke public/icons dari tanda merek (kotak bersudut potong). Jalankan sekali bila merek berubah.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/icons');
const PORT = 9347;
const EXE = [process.env.BROWSER_PATH, 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean).find((p) => existsSync(p));

/** `scale`: porsi tanda terhadap kanvas; maskable butuh zona aman, jadi lebih kecil. */
const svg = (size, scale) => {
  const m = size * scale;
  const o = (size - m) / 2;
  const c = m * 0.3;
  const pts = [[o + c, o], [o + m, o], [o + m, o + m - c], [o + m - c, o + m], [o, o + m], [o, o + c]].map((p) => p.join(',')).join(' ');
  return `<!doctype html><body style="margin:0;background:#070B14"><svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect width="${size}" height="${size}" fill="#070B14"/><polygon points="${pts}" fill="#2F80FF"/></svg></body>`;
};

const ICONS = [
  ['icon-192.png', 192, 0.62],
  ['icon-512.png', 512, 0.62],
  ['maskable-512.png', 512, 0.46],
  ['apple-180.png', 180, 0.6],
];

mkdirSync(OUT, { recursive: true });
spawn(EXE, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ca-icons-'))}`, 'about:blank'], { stdio: 'ignore', detached: true }).unref();
let browser;
for (let i = 0; i < 60 && !browser; i++) {
  try {
    const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
    browser = await puppeteer.connect({ browserWSEndpoint: v.webSocketDebuggerUrl, defaultViewport: null });
  } catch {
    await new Promise((r) => setTimeout(r, 250));
  }
}
const page = await browser.newPage();
for (const [name, size, scale] of ICONS) {
  await page.setViewport({ width: size, height: size });
  await page.setContent(svg(size, scale));
  await page.screenshot({ path: path.join(OUT, name), type: 'png' });
  console.log(name);
}
await browser.close();
process.exit(0);
