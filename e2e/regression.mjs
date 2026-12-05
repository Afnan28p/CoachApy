// Uji regresi Draft Assistant di browser sungguhan (Edge/Chrome lewat puppeteer-core).
// Menjalankan draft berskrip lewat klik, merekam isi panel tiap langkah, lalu membandingkan dengan baseline.
//
//   npm run build && node e2e/regression.mjs --record     simpan rekaman ke e2e/baseline.json
//   npm run build && node e2e/regression.mjs              bandingkan dengan baseline
//
// Opsi: --path=/#/draft (rute Draft Assistant), BROWSER_PATH=... (lokasi browser)
// Baseline hanya sah untuk data yang sama: jika snapshot berubah, rekam ulang dari versi yang sudah dipercaya.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = path.join(ROOT, 'e2e/baseline.json');
const argv = process.argv.slice(2);
const RECORD = argv.includes('--record');
const ROUTE = argv.find((a) => a.startsWith('--path='))?.slice(7) ?? '/#/draft';
const PORT = 4179;
const DEBUG_PORT = 9334;

const BROWSERS = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const SETTINGS = { templateId: 'mpl-10ban', tier: 'mythic', days: 7, side: 'blue', lane: 'all', mode: 'live', limitPool: false };
const MPL_DRAFT = [
  'Tigreal', 'Hanabi', 'Miya', 'Layla', 'Nana', 'Hirara',
  'Gloo', 'Lancelot', 'Kadita', 'Fanny', 'Gusion', 'Atlas',
  'Eudora', 'Obsidia', 'Estes', 'Sun',
  'Khufra', 'Paquito', 'Bruno', 'Silvanna',
];
const RANKED6_DRAFT = [
  'Tigreal', 'Hanabi', 'Miya', 'Layla', 'Nana', 'Hirara',
  'Gloo', 'Lancelot', 'Kadita', 'Fanny', 'Gusion', 'Atlas', 'Paquito', 'Bruno', 'Silvanna', 'Khufra',
];

const SCENARIOS = [
  { name: 'mpl-live-biru-semua-lane', settings: SETTINGS, draft: MPL_DRAFT },
  { name: 'ranked6-live-merah-exp', settings: { ...SETTINGS, templateId: 'ranked-6ban', side: 'red', lane: 'exp', tier: 'glory' }, draft: RANKED6_DRAFT },
  { name: 'mpl-latihan-dua-tim', settings: { ...SETTINGS, mode: 'practice', tier: 'epic', lane: 'roam' }, draft: MPL_DRAFT },
  { name: 'mpl-pro-indonesia', settings: { ...SETTINGS, tier: 'glory', statSource: 'pro', proRegion: 'ID', proSeason: 'latest' }, draft: MPL_DRAFT },
];

const PANELS = ['Saran ban (Biru)', 'Saran ban (Merah)', 'Prediksi pick lawan', 'Rekomendasi untukmu', 'Ringkasan draft', 'Draft board'];

/** Teks tanpa spasi dan tanpa glyph ikon lama, supaya pergantian ikon/tata letak tidak dianggap perubahan perilaku. */
async function capture(page) {
  return page.evaluate((panels) => {
    const clean = (el) => (el?.textContent ?? '').replace(/[\s✕⚠↶]/g, '');
    const out = { turn: clean(document.querySelector('[aria-live="polite"]')) };
    for (const p of panels) {
      const el = document.querySelector(`section[aria-label="${p}"]`);
      if (el) out[p] = clean(el);
    }
    return out;
  }, PANELS);
}

const waitReady = (page) => page.waitForSelector('button[aria-label="Fanny"], section[aria-label="Ringkasan draft"]', { timeout: 20000 });

async function open(page, base, settings) {
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((s) => {
    localStorage.clear();
    localStorage.setItem('da:settings', JSON.stringify(s));
  }, settings);
  await page.goto(`${base}${ROUTE}`, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitReady(page);
}

async function tapHero(page, name) {
  await page.$eval(`section[aria-label="Pilih hero"] button[aria-label="${name}"]`, (b) => b.click());
  await new Promise((r) => setTimeout(r, 30));
}

async function runScenario(page, base, sc) {
  await open(page, base, sc.settings);
  // snapshot pro dimuat asinkron
  if (sc.settings.statSource === 'pro') await page.waitForFunction(() => document.body.textContent.includes('Liquipedia'), { timeout: 20000 });
  const trace = [await capture(page)];
  for (const hero of sc.draft) {
    await tapHero(page, hero);
    trace.push(await capture(page));
  }
  return trace;
}

/** Perilaku interaktif selain urutan draft. */
async function runInteractions(page, base) {
  const r = {};
  const count = (sel) => page.$$eval(sel, (x) => x.length);
  const turn = () => page.$eval('[aria-live="polite"]', (e) => e.textContent.replace(/[\s↶]/g, ''));
  const btn = (text) =>
    page.evaluate((t) => {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent.replace(/[\s↶]/g, '').startsWith(t));
      if (!b) throw new Error(`tombol tidak ada: ${t}`);
      b.click();
    }, text);
  page.on('dialog', (d) => d.accept());

  await open(page, base, SETTINGS);
  await tapHero(page, 'Fanny');
  r.setelahBan = await turn();
  r.heroTerpakaiNonaktif = await page.$eval('section[aria-label="Pilih hero"] button[aria-label="Fanny"]', (b) => b.disabled);
  await btn('Undo');
  await new Promise((x) => setTimeout(x, 50));
  r.setelahUndo = await turn();
  r.heroAktifLagi = await page.$eval('section[aria-label="Pilih hero"] button[aria-label="Fanny"]', (b) => !b.disabled);

  // pencarian + Enter mengisi slot
  await page.type('input[aria-label="Cari hero"]', 'gusi');
  await new Promise((x) => setTimeout(x, 50));
  r.hasilCari = await count('section[aria-label="Pilih hero"] button[aria-label]');
  await page.keyboard.press('Enter');
  await new Promise((x) => setTimeout(x, 50));
  r.setelahEnter = await turn();

  // ketuk baris saran ban mengisi slot
  await page.$eval('section[aria-label^="Saran ban"] ol button', (b) => b.click());
  await new Promise((x) => setTimeout(x, 50));
  r.setelahKetukSaran = await turn();

  // draft bertahan setelah muat ulang
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitReady(page);
  r.setelahReload = await turn();

  await btn('Reset');
  await new Promise((x) => setTimeout(x, 50));
  r.setelahReset = await turn();

  // draft selesai masuk riwayat
  for (const h of MPL_DRAFT) await tapHero(page, h);
  await new Promise((x) => setTimeout(x, 100));
  r.riwayat = await page.evaluate(() => JSON.parse(localStorage.getItem('da:history') ?? '[]').length);
  r.freq = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('da:freq') ?? '{}')).length);
  r.footer = await page.evaluate(() => /Powered by\s*Rone Arena API\s*· Game data © Moonton · API maintained by ridwaanhall \/ RoneAI · Unofficial project, not affiliated with or\s*endorsed by Moonton/.test(document.querySelector('footer').textContent));
  return r;
}

/** Tidak boleh ada guliran horizontal di lebar 360 px (syarat mobile-first PRD). */
async function checkOverflow(page, base, paths) {
  const bad = [];
  await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true });
  for (const p of paths) {
    await page.goto(`${base}${p}`, { waitUntil: 'networkidle2' });
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    if (w[0] > w[1]) bad.push(`${p}: ${w[0]} > ${w[1]}`);
  }
  await page.setViewport({ width: 1280, height: 900 });
  return bad;
}

/**
 * Gambar hero dari CDN diblokir saat uji, jadi inisial cadangan ("Ma" sebelum "Masha") muncul tergantung waktu.
 * Inisial itu bukan perilaku: buang dari kedua sisi sebelum membandingkan.
 */
function makeNormalizer() {
  const names = JSON.parse(readFileSync(path.join(ROOT, 'public/data/heroes.json'), 'utf8')).heroes.map((h) => h.name.replace(/\s/g, ''));
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const beforeName = new RegExp(`(?:${[...new Set(names.map((n) => esc(n.slice(0, 2))))].join('|')})(?=(?:${names.map(esc).join('|')}))`, 'g');
  return (v) =>
    v
      .replace(/[A-Z][a-z](?=PRIORITYPICK|Prioritypickuntuktim|Herometalepas)/g, '')
      .replace(beforeName, '')
      .replace(/(Biru|Merah|kamu)((?:[A-Z][a-z])+)(?=[A-Z][a-z]{2,}|\d|Pick)/g, '$1');
}

function normalizeTree(o, f) {
  if (typeof o === 'string') return f(o);
  if (Array.isArray(o)) return o.map((x) => normalizeTree(x, f));
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, normalizeTree(v, f)]));
  return o;
}

function diff(a, b, at = '') {
  const out = [];
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out.push(...diff(a[k], b[k], `${at}/${k}`));
  } else if (a !== b) {
    out.push(`${at}\n    baseline: ${String(a).slice(0, 220)}\n    sekarang: ${String(b).slice(0, 220)}`);
  }
  return out;
}

/** Edge di Windows langsung keluar bila diluncurkan puppeteer.launch; jalankan sendiri lalu sambungkan lewat port debugging. */
async function startBrowser(executablePath) {
  const profile = mkdtempSync(path.join(tmpdir(), 'coachapy-e2e-'));
  spawn(executablePath, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank'], {
    stdio: 'ignore',
    detached: true,
  }).unref();
  for (let i = 0; i < 60; i++) {
    try {
      const v = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).json();
      return await puppeteer.connect({ browserWSEndpoint: v.webSocketDebuggerUrl, defaultViewport: null });
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error('Browser tidak merespons di port debugging.');
}

async function main() {
  const executablePath = BROWSERS.find((p) => existsSync(p));
  if (!executablePath) throw new Error('Browser tidak ditemukan; set BROWSER_PATH.');
  const server = await preview({ root: ROOT, logLevel: 'silent', preview: { port: PORT, strictPort: true } });
  const base = `http://localhost:${PORT}`;
  const browser = await startBrowser(executablePath);
  const errors = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    page.on('pageerror', (e) => errors.push(e.message));
    // gambar hero berasal dari CDN luar; tidak relevan untuk uji perilaku
    await page.setRequestInterception(true);
    page.on('request', (q) => (q.resourceType() === 'image' && !q.url().startsWith(base) ? q.abort() : q.continue()));

    const result = { scenarios: {}, interactions: null };
    for (const sc of SCENARIOS) {
      result.scenarios[sc.name] = await runScenario(page, base, sc);
      console.log(`  ${sc.name}: ${result.scenarios[sc.name].length} langkah`);
    }
    result.interactions = await runInteractions(page, base);
    console.log('  interaksi:', JSON.stringify(result.interactions));
    const overflow = await checkOverflow(page, base, argv.includes('--record') ? [ROUTE] : ['/', ROUTE]);

    if (errors.length) throw new Error(`Error JavaScript di halaman:\n${errors.join('\n')}`);
    if (overflow.length) throw new Error(`Guliran horizontal di 360 px:\n${overflow.join('\n')}`);

    if (RECORD) {
      writeFileSync(BASELINE, JSON.stringify(result));
      console.log(`Baseline disimpan: ${BASELINE}`);
    } else {
      const norm = makeNormalizer();
      const d = diff(normalizeTree(JSON.parse(readFileSync(BASELINE, 'utf8')), norm), normalizeTree(result, norm));
      if (d.length) {
        console.error(`REGRESI: ${d.length} perbedaan\n${d.slice(0, 6).join('\n')}`);
        process.exitCode = 1;
      } else {
        const n = Object.values(result.scenarios).reduce((s, t) => s + t.length, 0);
        console.log(`Lolos: ${n} langkah draft dan semua interaksi identik dengan baseline.`);
      }
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.httpServer.close(r));
  }
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (e) => {
    console.error(e.message);
    process.exit(1);
  },
);
