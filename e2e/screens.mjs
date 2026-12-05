// Membuat tangkapan layar produk asli untuk halaman awal: public/screens/*.webp
// Jalankan setelah build: npm run screens
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/screens');
const PORT = 4180;
const DEBUG_PORT = 9335;
const EDGE = [process.env.BROWSER_PATH, 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']
  .filter(Boolean)
  .find((p) => existsSync(p));

const heroes = JSON.parse(readFileSync(path.join(ROOT, 'public/data/heroes.json'), 'utf8')).heroes;
const ids = (names) => names.map((n) => heroes.find((h) => h.name === n).id);
const BASE_SETTINGS = { templateId: 'mpl-10ban', tier: 'glory', days: 7, side: 'blue', lane: 'all', mode: 'live', limitPool: false, statSource: 'pro', proRegion: 'ID', proSeason: 'latest' };
const BANS = ['Freya', 'Fanny', 'Marcel', 'Zhuxin', 'Phoveus', 'Guinevere'];
const FIRST = ['Sora', 'Lancelot', 'Kadita', 'Gusion', 'Khufra', 'Harley'];
// draft lengkap dengan 5 lane terisi di kedua tim, supaya tabel matchup terisi penuh
const FULL = [...BANS, 'Sora', 'Paquito', 'Hayabusa', 'Kadita', 'Lancelot', 'Eudora', 'Estes', 'Sun', 'Hilda', 'Gloo', 'Tigreal', 'Obsidia', 'Khufra', 'Bruno'];

const SHOTS = [
  { file: 'draft-board', actions: [...BANS, ...FIRST, 'Eudora', 'Obsidia', 'Estes', 'Sun', 'Tigreal'], settings: BASE_SETTINGS, closeSetup: true },
  { file: 'papan', actions: [], settings: BASE_SETTINGS, route: '/#/papan/demo', selector: '.board-main', width: 1300, height: 1200 },
  { file: 'scouting', actions: [], settings: BASE_SETTINGS, route: '/#/scouting', selector: 'main', width: 1100, height: 900 },
  { file: 'playbook', actions: [], settings: BASE_SETTINGS, route: '/#/playbook/demo', selector: 'main', width: 1000, height: 640 },
];

/** Papan contoh untuk tangkapan layar: setup Turtle, dua frame. */
function demoWorkspace() {
  const blue = ['Sora', 'Kadita', 'Obsidia', 'Lancelot', 'Khufra'];
  const red = ['Paquito', 'Eudora', 'Bruno', 'Hayabusa', 'Tigreal'];
  const tokens = [...blue.map((n) => [n, 'blue']), ...red.map((n) => [n, 'red'])].map(([n, team], i) => ({ id: `t${i}`, kind: 'hero', team, heroId: ids([n])[0], label: n }));
  const at = [[610, 770], [640, 640], [790, 880], [570, 640], [650, 730], [900, 520], [850, 590], [900, 660], [790, 510], [840, 650]];
  const positions = Object.fromEntries(at.map(([x, y], i) => [`t${i}`, { x, y }]));
  const drawings = [
    { id: 'a', type: 'arrow', color: '#22D3EE', from: { x: 570, y: 640 }, to: { x: 680, y: 700 } },
    { id: 'b', type: 'arrow', color: '#22D3EE', from: { x: 790, y: 880 }, to: { x: 750, y: 790 } },
    { id: 'c', type: 'circle', color: '#F5B942', center: { x: 738, y: 720 }, radius: 110 },
    { id: 'd', type: 'text', color: '#E6EDF7', at: { x: 300, y: 720 }, text: 'Setup Turtle 1:45' },
  ];
  const frames = ['0:00', '0:40', '1:15', '1:45'].map((time, i) => ({ id: `f${i}`, time, note: '', positions, drawings: i === 3 ? drawings : [] }));
  const play = {
    id: 'demo',
    title: 'Comp pick-off malam',
    category: 'komposisi',
    heroes: ids(['Khufra', 'Kadita', 'Lancelot', 'Obsidia', 'Sora']),
    text: 'Khufra membuka dari sisi hutan, Kadita menyiapkan burst, Lancelot masuk setelah kontrol mendarat.\n\nBerhenti mengejar begitu Turtle kedua muncul; pindah ke objektif.',
    boardIds: ['demo'],
    planIds: [],
    updatedAt: 0,
  };
  return { activeTeamId: 'demo', teams: [{ id: 'demo', name: 'Contoh', members: [], plans: [], playbook: [play], scrims: [], createdAt: 0, boards: [{ id: 'demo', title: 'Setup Turtle', tokens, frames, updatedAt: 0 }] }] };
}

async function connect() {
  const profile = mkdtempSync(path.join(tmpdir(), 'coachapy-shots-'));
  spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore', detached: true }).unref();
  for (let i = 0; i < 60; i++) {
    try {
      const v = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).json();
      return await puppeteer.connect({ browserWSEndpoint: v.webSocketDebuggerUrl, defaultViewport: null });
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error('Browser tidak merespons.');
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const server = await preview({ root: ROOT, logLevel: 'silent', preview: { port: PORT, strictPort: true } });
  const base = `http://localhost:${PORT}`;
  const browser = await connect();
  try {
    const page = await browser.newPage();
    for (const s of SHOTS) {
      await page.setViewport({ width: s.width ?? 1280, height: s.height ?? 800 });
      await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(
        (settings, actions) => {
          localStorage.clear();
          localStorage.setItem('da:settings', JSON.stringify(settings));
          localStorage.setItem('da:draft', JSON.stringify({ templateId: settings.templateId, actions }));
        },
        s.settings,
        ids(s.actions),
      );
      if (s.route) await page.evaluate((w) => localStorage.setItem('ca:workspace', w), JSON.stringify(demoWorkspace()));
      await page.goto(`${base}${s.route ?? '/#/draft'}`, { waitUntil: 'domcontentloaded' });
      await page.reload({ waitUntil: 'networkidle2' });
      await page.waitForFunction(() => document.body.textContent.includes('Liquipedia') && document.querySelector('.board, .board-main, .scout-grid, .plan-grid'), { timeout: 20000 });
      await page.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 4000); }); })));
      await new Promise((r) => setTimeout(r, 400));
      const file = path.join(OUT, `${s.file}.webp`);
      if (s.selector) {
        if (s.file === 'papan') await page.$$eval('.frame', (f) => f[f.length - 1].click());
        if (s.route) await new Promise((r) => setTimeout(r, 2500)); // gambar hero di dalam SVG
        await page.addStyleTag({ content: '.site-nav { position: static !important; }' });
        if (s.selector.startsWith('details')) await page.$eval(s.selector, (d) => (d.open = true));
        const el = await page.$(s.selector);
        await el.screenshot({ path: file, type: 'webp', quality: 82 });
      } else {
        await page.evaluate(() => document.querySelector('details.setup-card')?.removeAttribute('open'));
        await page.screenshot({ path: file, type: 'webp', quality: 82 });
      }
      console.log(`  ${s.file}.webp`);
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.httpServer.close(r));
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e.message);
    process.exit(1);
  },
);
