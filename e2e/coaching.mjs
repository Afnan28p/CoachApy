// Uji alur coaching di browser sungguhan: workspace, papan simulasi, draft plan, link hanya-lihat.
//   npm run build && node e2e/coaching.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4181;
const DEBUG_PORT = 9339;
const BASE = `http://localhost:${PORT}`;
const EXE = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
]
  .filter(Boolean)
  .find((p) => existsSync(p));

/**
 * Gambar hero datang dari CDN luar yang kadang lambat. Tes tidak boleh bergantung padanya:
 * pindah halaman selesai saat aplikasi siap (main tampil), bukan saat jaringan diam.
 */
function tolerateSlowCdn(page) {
  for (const name of ['goto', 'reload']) {
    const original = page[name].bind(page);
    page[name] = async (...args) => {
      const options = { waitUntil: 'domcontentloaded', timeout: 15000 };
      const res = await (name === 'goto' ? original(args[0], options) : original(options));
      await page.waitForSelector('main', { timeout: 8000 }).catch(() => {});
      await wait(250);
      return res;
    };
  }
  return page;
}

const results = [];
function check(name, ok, detail = '') {
  results.push(ok);
  console.log(`${ok ? 'OK   ' : 'GAGAL'} ${name}${detail ? ` (${detail})` : ''}`);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  const profile = mkdtempSync(path.join(tmpdir(), 'coachapy-coach-'));
  spawn(EXE, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore', detached: true }).unref();
  for (let i = 0; i < 60; i++) {
    try {
      const v = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).json();
      return await puppeteer.connect({ browserWSEndpoint: v.webSocketDebuggerUrl, defaultViewport: null });
    } catch {
      await wait(250);
    }
  }
  throw new Error('Browser tidak merespons.');
}

const clickText = (page, text, sel = 'button, a') =>
  page.evaluate(
    (t, s) => {
      const el = [...document.querySelectorAll(s)].find((x) => x.textContent.trim() === t || x.getAttribute('aria-label') === t);
      if (!el) throw new Error(`tidak ada: ${t}`);
      el.click();
    },
    text,
    sel,
  );
const fill = async (page, label, value) => {
  await page.click(`[aria-label="${label}"]`);
  await page.type(`[aria-label="${label}"]`, value);
};
const store = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ca:workspace') ?? 'null'));
const hero = (page, name) => page.$eval(`section[aria-label="Pilih hero"] button[aria-label="${name}"]`, (b) => b.click());

/** Klik lewat skrip tetap jalan pada elemen yang tergencet, jadi ukurannya diperiksa terpisah. */
const barHeight = (page) => page.$eval('.topbar', (b) => Math.round(b.getBoundingClientRect().height));

/** Titik layar untuk koordinat peta. */
const screenOf = (page, x, y) =>
  page.evaluate(
    (px, py) => {
      const svg = document.querySelector('.board-svg');
      const p = new DOMPoint(px, py).matrixTransform(svg.getScreenCTM());
      return { x: p.x, y: p.y };
    },
    x,
    y,
  );
async function drag(page, from, to, steps = 12) {
  const a = await screenOf(page, from.x, from.y);
  const b = await screenOf(page, to.x, to.y);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps });
  await page.mouse.up();
  await wait(30);
}

async function main() {
  if (!EXE) throw new Error('Browser tidak ditemukan; set BROWSER_PATH.');
  const server = await preview({ root: ROOT, logLevel: 'silent', preview: { port: PORT, strictPort: true } });
  const browser = await connect();
  const errors = [];
  try {
    const page = tolerateSlowCdn(await browser.newPage());
    await page.setViewport({ width: 1280, height: 900 });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.evaluateOnNewDocument(() => {
      const create = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (b) => {
        if (b.type !== 'image/svg+xml') window.__lastBlob = b;
        return create(b);
      };
    });
    await page.goto(`${BASE}/#/tim`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle2' });

    // workspace
    await fill(page, 'Nama tim', 'Kampus Esports');
    await clickText(page, 'Buat tim');
    await page.waitForSelector('[aria-label="Nama anggota"]');
    await page.select('section[aria-label="Anggota"] select', 'head-coach');
    await fill(page, 'Nama anggota', 'Coach Rio');
    await clickText(page, 'Tambah');
    await wait(50);
    let s = await store(page);
    check('tim dan anggota tersimpan', s.teams[0].name === 'Kampus Esports' && s.teams[0].members[0].role === 'head-coach');

    // papan
    await fill(page, 'Judul papan, mis. Setup Turtle', 'Setup Turtle');
    await clickText(page, 'Buat papan');
    await page.waitForSelector('.board-svg');
    await page.waitForSelector('section[aria-label="Pilih hero"] button[aria-label="Fanny"]');
    check('bilah atas papan terlihat utuh', (await barHeight(page)) >= 40, `${await barHeight(page)} px`);
    for (const n of ['Fanny', 'Gusion', 'Khufra', 'Kadita', 'Layla']) await hero(page, n);
    await clickText(page, 'Merah', '.seg__btn');
    for (const n of ['Tigreal', 'Lancelot', 'Eudora', 'Hanabi', 'Sora']) await hero(page, n);
    await hero(page, 'Miya');
    await wait(50);
    const blocked = await page.evaluate(() => document.body.textContent.includes('Tim ini sudah punya 5 hero'));
    const tokenCount = await page.$$eval('.token', (x) => x.length);
    check('10 token, hero keenam ditolak', tokenCount === 10 && blocked, `${tokenCount} token`);

    s = await store(page);
    const b0 = s.teams[0].boards[0];
    const first = b0.tokens[0];
    const p0 = b0.frames[0].positions[first.id];
    await drag(page, p0, { x: 500, y: 500 });
    s = await store(page);
    const moved = s.teams[0].boards[0].frames[0].positions[first.id];
    check('token berhenti tepat di titik lepas', Math.abs(moved.x - 500) < 3 && Math.abs(moved.y - 500) < 3, JSON.stringify(moved));

    await clickText(page, 'Undo');
    await wait(50);
    s = await store(page);
    check('undo mengembalikan posisi', s.teams[0].boards[0].frames[0].positions[first.id].x === p0.x);
    await clickText(page, 'Redo');
    await wait(50);

    // alat gambar
    await clickText(page, 'Panah');
    await drag(page, { x: 200, y: 200 }, { x: 400, y: 200 });
    await clickText(page, 'Area');
    await drag(page, { x: 700, y: 700 }, { x: 800, y: 700 });
    await clickText(page, 'Pena');
    await drag(page, { x: 300, y: 600 }, { x: 420, y: 700 });
    await clickText(page, 'Label teks');
    await fill(page, 'Isi label teks', 'Turtle 1:45');
    const tp = await screenOf(page, 500, 300);
    await page.mouse.click(tp.x, tp.y);
    await wait(50);
    s = await store(page);
    const types = s.teams[0].boards[0].frames[0].drawings.map((d) => d.type).sort().join(',');
    check('panah, area, pena, label tersimpan', types === 'arrow,circle,pen,text', types);

    await clickText(page, 'Hapus');
    const ep = await screenOf(page, 300, 200);
    await page.mouse.click(ep.x, ep.y);
    await wait(50);
    s = await store(page);
    check('penghapus menghapus coretan', s.teams[0].boards[0].frames[0].drawings.length === 3);

    // kunci layer
    await clickText(page, 'Pindah token');
    await clickText(page, 'Token', '.tool--wide');
    const before = (await store(page)).teams[0].boards[0].frames[0].positions[first.id];
    await drag(page, before, { x: 300, y: 300 });
    const after = (await store(page)).teams[0].boards[0].frames[0].positions[first.id];
    check('kunci layer menahan token', before.x === after.x && before.y === after.y);
    await clickText(page, 'Token', '.tool--wide');

    // skenario 10 frame
    const t0 = Date.now();
    for (let i = 1; i < 10; i++) {
      await clickText(page, 'Frame berikutnya');
      await wait(20);
      const cur = (await store(page)).teams[0].boards[0].frames[i].positions[first.id];
      await drag(page, cur, { x: 200 + i * 60, y: 800 - i * 60 }, 4);
    }
    s = await store(page);
    const board = s.teams[0].boards[0];
    check('skenario 10 frame', board.frames.length === 10, `${Date.now() - t0} ms lewat skrip`);

    // kelancaran menggeser token
    await page.evaluate(() => {
      window.__f = [];
      const loop = (t) => {
        window.__f.push(t);
        window.__raf = requestAnimationFrame(loop);
      };
      window.__raf = requestAnimationFrame(loop);
    });
    const tok = board.tokens[1];
    const last = board.frames[9].positions[tok.id];
    const a = await screenOf(page, last.x, last.y);
    const b = await screenOf(page, 700, 300);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (let i = 1; i <= 120; i++) {
      await page.mouse.move(a.x + ((b.x - a.x) * i) / 120, a.y + ((b.y - a.y) * i) / 120);
      await wait(8);
    }
    await page.mouse.up();
    const fps = await page.evaluate(() => {
      cancelAnimationFrame(window.__raf);
      const f = window.__f;
      const gaps = f.slice(1).map((x, i) => x - f[i]).sort((p, q) => p - q);
      return { avg: (1000 * (f.length - 1)) / (f[f.length - 1] - f[0]), p95: gaps[Math.floor(gaps.length * 0.95)] };
    });
    check('menggeser token mendekati 60 fps', fps.avg >= 50, `${fps.avg.toFixed(1)} fps, p95 ${fps.p95.toFixed(1)} ms, headless`);

    // putar
    await page.$$eval('.frame', (f) => f[0].click());
    await wait(50);
    await clickText(page, 'Putar');
    await wait(1200);
    const mid = await page.evaluate(() => document.querySelector('.frame--on b').textContent);
    check('pemutaran berpindah frame', mid !== '1', `frame ${mid}`);
    await clickText(page, 'Berhenti');

    // bertahan setelah muat ulang
    await page.reload({ waitUntil: 'networkidle2' });
    await page.waitForSelector('.board-svg');
    check('papan bertahan setelah reload', (await page.$$eval('.frame', (x) => x.length)) === 10);

    // link hanya-lihat
    await clickText(page, 'Bagikan');
    await page.waitForSelector('[aria-label="Link hanya-lihat"]');
    const link = await page.$eval('[aria-label="Link hanya-lihat"]', (i) => i.value);
    check('panjang link wajar', link.length < 60000, `${link.length} karakter`);
    const viewer = tolerateSlowCdn(await browser.newPage());
    await viewer.setViewport({ width: 1280, height: 900 });
    viewer.on('pageerror', (e) => errors.push(e.message));
    await viewer.goto(link, { waitUntil: 'networkidle2' });
    await viewer.waitForSelector('.board-svg');
    const bv = await viewer.evaluate(() => ({
      tokens: document.querySelectorAll('.token').length,
      frames: document.querySelectorAll('.frame').length,
      tools: document.querySelectorAll('.toolbar, .topbar__title').length,
      badge: document.body.textContent.includes('Hanya lihat'),
    }));
    check('link: papan tampil tanpa alat edit', bv.tokens === 10 && bv.frames === 10 && bv.tools === 0 && bv.badge, JSON.stringify(bv));
    const q = await viewer.evaluate(() => {
      const t = document.querySelector('.token');
      const r = t.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, before: t.getAttribute('transform') };
    });
    await viewer.mouse.move(q.x, q.y);
    await viewer.mouse.down();
    await viewer.mouse.move(q.x + 120, q.y + 80, { steps: 6 });
    await viewer.mouse.up();
    const afterT = await viewer.$eval('.token', (t) => t.getAttribute('transform'));
    check('link: token tidak bisa dipindah', afterT === q.before);
    await viewer.goto(`${BASE}/#/lihat/rusak`, { waitUntil: 'networkidle2' });
    await viewer.reload({ waitUntil: 'networkidle2' });
    await wait(200);
    check('link rusak menampilkan pesan', await viewer.evaluate(() => document.body.textContent.includes('Link ini rusak')));
    await viewer.close();

    // draft plan
    await page.goto(`${BASE}/#/tim`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('[aria-label="Nama lawan"]');
    await fill(page, 'Nama lawan', 'RRQ Hoshi');
    await clickText(page, 'Buat rencana');
    await page.waitForSelector('section[aria-label="Target ban"] .suggest button', { timeout: 15000 });
    check('bilah atas draft plan terlihat utuh', (await barHeight(page)) >= 40);
    await page.$eval('section[aria-label="Target ban"] .suggest button', (b) => b.click());
    await page.waitForSelector('section[aria-label="First pick"] .suggest button');
    await page.$eval('section[aria-label="First pick"] .suggest button', (b) => b.click());
    await fill(page, 'Tambah hero lawan yang diantisipasi', 'fanny');
    await page.keyboard.press('Enter');
    await page.waitForSelector('section[aria-label="Counter cadangan"] .suggest button', { timeout: 15000 });
    await page.$eval('section[aria-label="Counter cadangan"] .suggest button', (b) => b.click());
    await page.$eval('section[aria-label="Papan terkait"] input', (i) => i.click());
    await fill(page, 'Catatan rencana', 'Ban jungle mereka dulu.');
    await wait(50);
    s = await store(page);
    const plan = s.teams[0].plans[0];
    check(
      'draft plan terisi dari saran data',
      plan.banTargets.length === 1 && plan.firstPicks.length === 1 && plan.counters[0].answers.length === 1 && plan.boardIds.length === 1 && plan.notes.length > 0,
    );
    await clickText(page, 'Bagikan');
    await page.waitForSelector('[aria-label="Link hanya-lihat"]');
    const planLink = await page.$eval('[aria-label="Link hanya-lihat"]', (i) => i.value);
    const v2 = tolerateSlowCdn(await browser.newPage());
    v2.on('pageerror', (e) => errors.push(e.message));
    await v2.goto(planLink, { waitUntil: 'networkidle2' });
    await v2.waitForFunction(() => document.body.textContent.includes('RRQ Hoshi'), { timeout: 15000 }).catch(() => {});
    const pv = await v2.evaluate(() => ({
      name: document.body.textContent.includes('RRQ Hoshi'),
      note: document.body.textContent.includes('Ban jungle mereka dulu.'),
      inputs: document.querySelectorAll('main input, main textarea, main select').length,
    }));
    check('link rencana hanya lihat', pv.name && pv.note && pv.inputs === 0, JSON.stringify(pv));
    await v2.close();

    // cadangan: ekspor lalu impor lewat antarmuka
    await page.goto(`${BASE}/#/tim`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('[aria-label="Berkas cadangan tim"]');
    const backup = await page.evaluate(() => {
      const t = JSON.parse(localStorage.getItem('ca:workspace')).teams[0];
      return JSON.stringify({ format: 'coach-apy-team', version: 1, team: t });
    });
    await page.evaluate((text) => {
      const dt = new DataTransfer();
      dt.items.add(new File([text], 'tim.json', { type: 'application/json' }));
      const input = document.querySelector('[aria-label="Berkas cadangan tim"]');
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, backup);
    await wait(200);
    s = await store(page);
    check('impor cadangan menjadi tim baru', s.teams.length === 2 && s.teams[1].boards[0].frames.length === 10);

    // scouting
    await page.goto(`${BASE}/#/scouting`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('.scout-grid');
    await page.select('select[aria-label="Tim"]', 'ONIC');
    await wait(100);
    const sc = await page.evaluate(() => ({
      record: document.querySelector('.stat-strip b').textContent,
      lists: document.querySelectorAll('.stat-list').length,
      rows: document.querySelectorAll('.stat-list li').length,
      credit: document.body.textContent.includes('Liquipedia'),
    }));
    check('scouting menampilkan profil tim', /^\d+-\d+$/.test(sc.record) && sc.lists === 3 && sc.rows >= 12 && sc.credit, JSON.stringify(sc));
    await clickText(page, 'Buat draft plan melawan ONIC');
    await page.waitForSelector('[aria-label="Nama lawan"]');
    s = await store(page);
    const active = () => s.teams.find((t) => t.id === s.activeTeamId);
    const fromScout = active().plans.at(-1);
    check('scouting membuat draft plan', fromScout.opponent === 'ONIC' && fromScout.banTargets.length === 3);

    // hero pool
    await page.goto(`${BASE}/#/pemain/${active().members[0].id}`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('[aria-label="Tambah hero ke pool"]');
    await fill(page, 'Tambah hero ke pool', 'fanny');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[aria-label="Tingkat Fanny"]');
    await page.select('[aria-label="Tingkat Fanny"]', '3');
    await wait(50);
    s = await store(page);
    check('hero pool dengan tingkat kenyamanan', active().members[0].pool[0]?.comfort === 3);
    await page.goto(`${BASE}/#/tim`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('[aria-label="Playbook"]');
    await clickText(page, 'Pakai pool tim di Draft Assistant');
    await wait(50);
    const applied = await page.evaluate(() => ({ pool: JSON.parse(localStorage.getItem('da:pool')), limit: JSON.parse(localStorage.getItem('da:settings')).limitPool }));
    check('pool tim dipakai Draft Assistant', applied.pool.length === 1 && applied.limit === true);
    await page.goto(`${BASE}/#/draft`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('section[aria-label="Rekomendasi untukmu"]');
    const recs = await page.$$eval('section[aria-label="Rekomendasi untukmu"] ol strong', (x) => x.map((e) => e.textContent));
    check('rekomendasi terbatas ke pool', recs.length === 1 && recs[0] === 'Fanny', recs.join(','));
    await page.evaluate(() => {
      localStorage.removeItem('da:pool');
      localStorage.removeItem('da:settings');
    });

    // playbook
    await page.goto(`${BASE}/#/tim`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('[aria-label="Judul strategi"]');
    await fill(page, 'Judul strategi', 'Comp pick-off');
    await clickText(page, 'Buat strategi');
    await page.waitForSelector('[aria-label="Penjelasan strategi"]');
    await fill(page, 'Tambah hero', 'khufra');
    await page.keyboard.press('Enter');
    await fill(page, 'Penjelasan strategi', 'Khufra membuka.');
    await page.$eval('section[aria-label="Materi terkait"] input', (i) => i.click());
    await wait(50);
    s = await store(page);
    const play = active().playbook[0];
    check('playbook menautkan materi', play.heroes.length === 1 && play.boardIds.length === 1 && play.text.length > 0);
    await clickText(page, 'Bagikan');
    await page.waitForSelector('[aria-label="Link hanya-lihat"]');
    const playLink = await page.$eval('[aria-label="Link hanya-lihat"]', (i) => i.value);
    const v3 = tolerateSlowCdn(await browser.newPage());
    v3.on('pageerror', (e) => errors.push(e.message));
    await v3.goto(playLink, { waitUntil: 'networkidle2' });
    await v3.waitForFunction(() => document.body.textContent.includes('Khufra membuka.'), { timeout: 15000 }).catch(() => {});
    const plv = await v3.evaluate(() => ({ ok: document.body.textContent.includes('Khufra membuka.'), inputs: document.querySelectorAll('main input, main textarea, main select').length }));
    check('link playbook hanya lihat', plv.ok && plv.inputs === 0, JSON.stringify(plv));
    await v3.close();

    // catatan scrim
    await page.goto(`${BASE}/#/tim`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('[aria-label="Lawan scrim"]');
    await fill(page, 'Lawan scrim', 'Tim Sebelah');
    await clickText(page, 'Catat scrim');
    await page.waitForSelector('[aria-label="Link VOD"]');
    await page.select('[aria-label="Hasil"]', 'loss');
    await fill(page, 'Tambah hero draft kita', 'fanny');
    await page.keyboard.press('Enter');
    await fill(page, 'Catatan Coach Rio', 'Telat rotasi.');
    await fill(page, 'Link VOD', 'javascript:alert(1)');
    await wait(50);
    check('link VOD berbahaya ditolak', await page.evaluate(() => document.body.textContent.includes('Link harus diawali')));
    await page.$eval('[aria-label="Link VOD"]', (i) => i.select());
    await page.type('[aria-label="Link VOD"]', 'https://www.youtube.com/watch?v=abc');
    await fill(page, 'Waktu penanda', '12:34');
    await fill(page, 'Isi penanda', 'Salah rotasi');
    await clickText(page, 'Tambah penanda');
    await wait(50);
    const href = await page.$eval('section[aria-label="VOD"] .items a', (a) => a.href);
    s = await store(page);
    const scrim = active().scrims[0];
    check('catatan scrim tersimpan', scrim.result === 'loss' && scrim.ourPicks.length === 1 && Object.values(scrim.playerNotes)[0] === 'Telat rotasi.');
    check('penanda waktu VOD', href.endsWith('t=754s'), href);

    // latihan melawan AI
    await page.goto(`${BASE}/#/latihan`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('section[aria-label="Pilih hero"] .cell:not([disabled])');
    const tr0 = Date.now();
    for (;;) {
      const st = await page.$eval('[aria-live="polite"] strong', (e) => e.textContent);
      if (st.includes('selesai')) break;
      if (Date.now() - tr0 > 60000) throw new Error('latihan macet: ' + st);
      if (st.includes('giliranmu')) await page.$eval('section[aria-label="Pilih hero"] .cell:not([disabled])', (b) => b.click());
      await wait(60);
    }
    const tr = await page.evaluate(() => ({
      score: document.querySelector('.result-big')?.textContent,
      summary: !!document.querySelector('section[aria-label="Ringkasan draft"]'),
    }));
    check('latihan melawan AI selesai', /^\d\/5$/.test(tr.score ?? '') && tr.summary, JSON.stringify(tr));

    // mengikuti rekomendasi di setiap pick harus memberi skor penuh
    await clickText(page, 'Latihan lagi');
    await page.waitForSelector('section[aria-label="Pengaturan latihan"] input[type="checkbox"]');
    await page.$eval('section[aria-label="Pengaturan latihan"] input[type="checkbox"]', (c) => c.click());
    const tr1 = Date.now();
    for (;;) {
      const st = await page.$eval('[aria-live="polite"] strong', (e) => e.textContent);
      if (st.includes('selesai')) break;
      if (Date.now() - tr1 > 60000) throw new Error('latihan macet: ' + st);
      if (st.includes('giliranmu')) {
        await page.evaluate(() => (document.querySelector('section[aria-label="Rekomendasi untukmu"] .result') ?? document.querySelector('section[aria-label="Pilih hero"] .cell:not([disabled])')).click());
      }
      await wait(60);
    }
    const full = await page.$eval('.result-big', (e) => e.textContent);
    check('skor latihan naik saat mengikuti rekomendasi', full === '5/5', full);

    // jadwal
    await page.goto(`${BASE}/#/jadwal`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('[aria-label="Judul agenda"]');
    await fill(page, 'Judul agenda', 'Scrim vs Tim Sebelah, BO3');
    await clickText(page, 'Simpan agenda');
    await wait(60);
    s = await store(page);
    check('agenda tersimpan', active().events.length === 1);
    await clickText(page, 'Unduh kalender');
    await wait(100);
    const ics = await page.evaluate(() => window.__lastBlob.text());
    check('berkas kalender dengan alarm', ics.includes('BEGIN:VEVENT') && ics.includes('TRIGGER:-PT1H') && ics.includes('BO3') && ics.includes('\r\n'));

    // statistik pemain dari dua scrim
    const member = active().members[0];
    const fillLine = async (kda, hero) => {
      await page.waitForSelector(`[aria-label="Kill ${member.name}"]`);
      if (hero) {
        await fill(page, 'Tambah hero draft kita', hero);
        await page.keyboard.press('Enter');
        await wait(60);
        await page.$eval(`[aria-label="Hero ${member.name}"]`, (sel) => {
          sel.value = sel.options[1].value;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }
      for (const [l, v] of [['Kill', kda[0]], ['Death', kda[1]], ['Assist', kda[2]]]) {
        await page.$eval(`[aria-label="${l} ${member.name}"]`, (i) => i.select());
        await page.type(`[aria-label="${l} ${member.name}"]`, String(v));
      }
      await wait(60);
    };
    await page.goto(`${BASE}/#/scrim/${scrim.id}`, { waitUntil: 'networkidle2' });
    await fillLine([6, 2, 8]);
    await page.goto(`${BASE}/#/tim`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('[aria-label="Lawan scrim"]');
    await fill(page, 'Lawan scrim', 'Tim Kedua');
    await clickText(page, 'Catat scrim');
    await fillLine([2, 4, 3], 'gusion');
    await page.goto(`${BASE}/#/statistik`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('.stat-strip');
    const st = await page.evaluate(() => ({ n: document.querySelector('.stat-strip b').textContent, dots: document.querySelectorAll('.trend circle').length, kda: document.querySelectorAll('.stat-strip b')[2].textContent }));
    check('statistik pemain dari catatan scrim', st.n === '2' && st.dots === 2 && st.kda === '3,2', JSON.stringify(st));
    const cbox = await (await page.$('.trend svg')).boundingBox();
    await page.mouse.move(cbox.x + cbox.width / 2, cbox.y + 80);
    await wait(60);
    check('tooltip grafik muncul', !!(await page.$('.trend__tip')));

    // ekspor PNG: gambar hero ikut, kanvas tidak tainted
    await page.goto(`${BASE}/#/papan/${board.id}`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('.board-svg');
    await page.evaluate(() => (window.__lastBlob = null));
    await clickText(page, 'PNG');
    await page.waitForFunction(() => window.__lastBlob?.type === 'image/png', { timeout: 45000 });
    const pngSize = await page.evaluate(() => window.__lastBlob.size);
    check('ekspor PNG papan', pngSize > 800000, `${Math.round(pngSize / 1024)} KB, memuat gambar peta`);
    const mapOk = await page.evaluate(async () => {
      const el = document.querySelector('.board-map');
      return { el: !!el, ok: el ? (await fetch(el.src)).ok : false, below: el ? !!(el.compareDocumentPosition(document.querySelector('.board-svg')) & 4) : false };
    });
    check('gambar peta dimuat di bawah token dan coretan', mapOk.el && mapOk.ok && mapOk.below, JSON.stringify(mapOk));

    // cetak
    const pv2 = tolerateSlowCdn(await browser.newPage());
    await pv2.evaluateOnNewDocument(() => {
      window.__printed = 0;
      window.print = () => window.__printed++;
    });
    await pv2.goto(`${link}?cetak=1`, { waitUntil: 'networkidle2' });
    await pv2.waitForFunction(() => window.__printed === 1, { timeout: 25000 });
    const sheet = await pv2.$$eval('.print-grid figure', (x) => x.length);
    await pv2.emulateMediaType('print');
    const pdf = await pv2.pdf({ format: 'A4', printBackground: true });
    const pdfBoard = pdf.length;
    check('PDF papan: storyboard semua frame', sheet === 10 && pdfBoard > 20000, `${sheet} frame, ${Math.round(pdfBoard / 1024)} KB`);
    await pv2.emulateMediaType('screen');
    await pv2.goto(`${planLink}?cetak=1`, { waitUntil: 'networkidle2' });
    await pv2.reload({ waitUntil: 'networkidle2' });
    await pv2.waitForFunction(() => window.__printed === 1, { timeout: 25000 });
    await pv2.emulateMediaType('print');
    if (process.env.PRINT_SHOT) await pv2.screenshot({ path: process.env.PRINT_SHOT });
    const printCss = await pv2.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, nav: getComputedStyle(document.querySelector('.site-nav')).display }));
    check('tampilan cetak terang tanpa navigasi', printCss.bg === 'rgb(255, 255, 255)' && printCss.nav === 'none', JSON.stringify(printCss));
    await pv2.close();

    // 360 px
    await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true });
    const routes = ['/#/tim', `/#/papan/${board.id}`, `/#/rencana/${plan.id}`, link.slice(link.indexOf('/#/')), '/#/scouting', '/#/latihan', `/#/playbook/${play.id}`, `/#/scrim/${scrim.id}`, `/#/pemain/${active().members[0].id}`, '/#/jadwal', '/#/statistik', '/#/lane-hero'];
    for (const r of routes) {
      await page.goto(`${BASE}${r}`, { waitUntil: 'networkidle2' });
      await wait(200);
      const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      check(`tanpa guliran horizontal 360 px: ${r.slice(0, 18)}`, w[0] <= w[1], `${w[0]}/${w[1]}`);
    }
    // PWA: terpasang, dan tetap jalan tanpa jaringan
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`${BASE}/#/draft`, { waitUntil: 'networkidle2' });
    const pwa = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const m = await (await fetch(document.querySelector('link[rel=manifest]').href)).json();
      const icons = await Promise.all(m.icons.map((i) => fetch(new URL(i.src, location.href)).then((r) => r.ok)));
      return { sw: !!reg.active, name: m.name, standalone: m.display, icons: icons.every(Boolean) };
    });
    check('PWA: manifest, ikon, service worker', pwa.sw && pwa.name === 'Coach Apy' && pwa.standalone === 'standalone' && pwa.icons, JSON.stringify(pwa));
    await wait(1500);
    await page.reload({ waitUntil: 'networkidle2' });
    await wait(800);
    await page.setOfflineMode(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button[aria-label="Fanny"]', { timeout: 10000 }).catch(() => {});
    const off = await page.evaluate(() => ({ picker: !!document.querySelector('button[aria-label="Fanny"]'), board: !!document.querySelector('section[aria-label="Draft board"]') }));
    check('offline: Draft Assistant tetap jalan', off.picker && off.board, JSON.stringify(off));
    await page.goto(`${BASE}/#/tim`, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await wait(500);
    check('offline: workspace tetap terbaca', await page.evaluate(() => document.body.textContent.includes('Kampus Esports')));
    await page.setOfflineMode(false);

    // navbar desktop: nama sama dengan halaman awal, menu turun lewat kursor
    await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('.feat h3');
    const names = await page.evaluate(() => ({
      home: [...document.querySelectorAll('.feat h3')].map((h) => h.textContent.trim().toLowerCase()),
      nav: [...document.querySelectorAll('.site-nav__links .nav-link')].map((a) => a.textContent.trim().toLowerCase()),
    }));
    check('nama navbar sama dengan halaman awal', names.home.every((h) => names.nav.includes(h)), names.nav.join(', '));
    check('menu turun tertutup sebelum kursor datang', !(await page.$('.nav-menu')));
    const groups = await page.$$('.nav-group');
    await groups[1].hover();
    await page.waitForSelector('.nav-menu');
    const menu = await page.$$eval('.nav-menu b', (x) => x.map((e) => e.textContent));
    check('hover membuka pilihan yang terpisah', menu.includes('Jadwal') && menu.includes('Statistik pemain') && menu.includes('Review scrim'), menu.join(', '));
    const fits = await page.evaluate(() => ({ r: Math.round(document.querySelector('.nav-menu').getBoundingClientRect().right), vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth }));
    check('menu turun tidak keluar dari layar', fits.r <= fits.vw && fits.sw <= fits.vw, JSON.stringify(fits));
    const box2 = await (await page.$('.nav-menu a:nth-child(3)')).boundingBox();
    await page.mouse.move(box2.x + 30, box2.y + 10, { steps: 8 });
    await wait(250);
    check('menu tetap terbuka saat kursor pindah ke pilihan', !!(await page.$('.nav-menu')));
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForFunction(() => location.hash === '#/jadwal', { timeout: 3000 });
    check('pilihan menu turun membuka halaman', true);
    await page.mouse.move(600, 500);
    await wait(250);
    check('menu menutup saat kursor pergi', !(await page.$('.nav-menu')));
    await page.goto(`${BASE}/#/tim?bagian=playbook`, { waitUntil: 'networkidle2' });
    await wait(200);
    check('Playbook di navbar menuju bagiannya', await page.$eval('section[aria-label="Playbook"]', (e) => e.hasAttribute('data-target')));
    await page.focus('.nav-caret');
    await wait(60);
    const kbOpen = !!(await page.$('.nav-menu'));
    await page.keyboard.press('Escape');
    await wait(60);
    check('menu turun bisa lewat keyboard dan ditutup Esc', kbOpen && !(await page.$('.nav-menu')));

    // tablet: lebar desktop tapi tanpa kursor
    await page.setViewport({ width: 1100, height: 800, hasTouch: true, isMobile: true });
    await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('.nav-caret');
    await page.tap('.nav-caret');
    await wait(250);
    const tapOpen = !!(await page.$('.nav-menu'));
    await page.touchscreen.tap(500, 500);
    await wait(250);
    check('tablet: ketuk membuka, ketuk di luar menutup', tapOpen && !(await page.$('.nav-menu')));
    await page.setViewport({ width: 1280, height: 900 });

    // interaksi modern
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('.showcase__tabs button');
    await page.$$eval('.showcase__tabs button', (b) => b[2].click());
    await wait(60);
    const tabImg = await page.$eval('.showcase__stage img.is-on', (i) => i.src);
    check('tab pratinjau mengganti gambar', tabImg.includes('scouting'), tabImg.split('/').pop());
    await wait(900);
    const nums = await page.$$eval('.strip b', (x) => x.map((e) => e.textContent));
    // angka harapan dibaca dari berkas data, bukan ditulis tetap: data diperbarui terjadwal
    const heroCount = JSON.parse(readFileSync(path.join(ROOT, 'public/data/heroes.json'), 'utf8')).heroes.length;
    const gameCount = JSON.parse(readFileSync(path.join(ROOT, 'public/data/pro/pro-stats.json'), 'utf8')).entries.reduce((n, e) => n + e.games, 0);
    check('angka data sampai ke nilai akhir', nums[0] === heroCount.toLocaleString('id-ID') && nums[1] === gameCount.toLocaleString('id-ID'), nums.join(' | '));
    const hiddenBefore = await page.$$eval('.feat', (x) => x.filter((e) => getComputedStyle(e).opacity === '0').length);
    for (const el of await page.$$('.feat')) {
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await wait(150);
    }
    await wait(500);
    const hiddenAfter = await page.$$eval('.feat', (x) => x.filter((e) => !e.classList.contains('is-in')).length);
    check('animasi muncul saat digulir', hiddenBefore > 0 && hiddenAfter === 0, `${hiddenBefore} tersembunyi, sisa ${hiddenAfter}`);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.reload({ waitUntil: 'networkidle2' });
    await page.waitForSelector('.feat');
    await wait(200);
    const calmHidden = await page.$$eval('.feat', (x) => x.filter((e) => getComputedStyle(e).opacity === '0').length);
    check('gerak dikurangi: tidak ada isi tersembunyi', calmHidden === 0);
    await page.emulateMediaFeatures([]);

    await page.keyboard.down('Control');
    await page.keyboard.press('k');
    await page.keyboard.up('Control');
    await page.waitForSelector('.cmd input');
    const cover = await page.$eval('.cmd', (e) => Math.round(e.getBoundingClientRect().height));
    await page.mouse.click(30, 600);
    await wait(80);
    check('palet menutupi layar dan klik di luar menutupnya', cover >= 800 && !(await page.$('.cmd')), `${cover} px`);
    await page.keyboard.down('Control');
    await page.keyboard.press('k');
    await page.keyboard.up('Control');
    await page.waitForSelector('.cmd input');
    await page.type('.cmd input', 'jadw');
    await wait(60);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.hash === '#/jadwal', { timeout: 3000 });
    check('Ctrl+K: cari lalu Enter membuka halaman', !(await page.$('.cmd')));
    await page.waitForSelector('[aria-label="Judul agenda"]');
    await page.type('[aria-label="Judul agenda"]', 'Tes notifikasi');
    await clickText(page, 'Simpan agenda');
    await page.waitForSelector('.toast', { timeout: 2000 });
    check('notifikasi aksi muncul', (await page.$eval('.toast', (t) => t.textContent)) === 'Agenda disimpan');

    // lane hero: data, filter, pilihan lane, override
    await page.setViewport({ width: 1280, height: 900 });
    await page.evaluate(() => {
      localStorage.removeItem('ca:lanes');
      localStorage.removeItem('da:draft');
      localStorage.removeItem('da:lane-choice');
      localStorage.setItem('da:settings', JSON.stringify({ templateId: 'mpl-10ban', tier: 'glory', days: 7, side: 'blue', lane: 'all', mode: 'live', limitPool: false, statSource: 'pro', proRegion: 'all', proSeason: 'latest' }));
    });
    await page.goto(`${BASE}/#/lane-hero`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('li[aria-label="Masha"]');
    await clickText(page, 'Pro MPL', '.seg__btn');
    await wait(80);
    const rowOf = (n) => page.$eval(`li[aria-label="${n}"]`, (e) => e.textContent);
    const masha = await rowOf('Masha');
    const mashaId = JSON.parse(readFileSync(path.join(ROOT, 'public/data/heroes.json'), 'utf8')).heroes.find((h) => h.name === 'Masha').id;
    const mc = JSON.parse(readFileSync(path.join(ROOT, 'public/data/pro/hero-lanes.json'), 'utf8')).pro[mashaId];
    const roamPct = `${Math.round((100 * mc.roam) / Object.values(mc).reduce((a, b) => a + b, 0))}%`;
    check('Masha: Roam jadi lane utama, flex EXP', /Flex/.test(masha) && masha.indexOf('Roam') < masha.indexOf('EXP') && masha.includes(`Roam${roamPct}`), masha.slice(0, 70));
    const cici = await rowOf('Cici');
    check('Cici: Gold lalu EXP', cici.indexOf('Gold') < cici.indexOf('EXP') && /Flex/.test(cici), cici.slice(0, 70));
    await page.click('button[aria-label="Atur lane Masha"]');
    await page.waitForSelector('.lane-edit');
    await page.$$eval('.lane-edit .chip', (c) => c.find((x) => x.textContent === 'Mid').click());
    await wait(80);
    check('override tampil sebagai manual', /manual/.test(await rowOf('Masha')));
    await page.goto(`${BASE}/#/draft`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('section[aria-label="Pilih hero"]');
    await page.$$eval('section[aria-label="Pilih hero"] .chips:nth-of-type(2) .chip', (c) => c.find((x) => x.textContent === 'Roam').click());
    await wait(80);
    const roam = await page.$$eval('section[aria-label="Pilih hero"] .cell', (c) => c.map((e) => e.textContent));
    const mashaCell = roam.find((t) => t.startsWith('Masha')) ?? '';
    check('filter Roam: Masha sebagai lane utama, hero lain dengan badge Flex', mashaCell === 'Masha' && roam.some((t) => /Flex \d+%/.test(t)), roam.filter((t) => t.includes('Flex')).slice(0, 4).join(' | '));
    await page.evaluate(() => localStorage.removeItem('ca:lanes'));
    await page.reload({ waitUntil: 'networkidle2' });
    await page.waitForSelector('section[aria-label="Pilih hero"] button[aria-label="Cici"]');
    for (const h of ['Tigreal', 'Hanabi', 'Miya', 'Layla', 'Nana', 'Hirara', 'Cici']) await hero(page, h);
    await wait(80);
    const laneOf = () => page.$eval('button[aria-label^="Ganti lane Cici"]', (b) => b.textContent);
    const laneA = await laneOf();
    await page.click('button[aria-label^="Ganti lane Cici"]');
    await wait(80);
    const laneB = await laneOf();
    check('hero flex: lane bisa dipilih di Draft Board', laneA === 'Gold' && laneB === 'EXP', `${laneA} lalu ${laneB}`);
    await page.reload({ waitUntil: 'networkidle2' });
    await page.waitForSelector('button[aria-label^="Ganti lane Cici"]');
    check('lane pilihan bertahan setelah muat ulang', (await laneOf()) === 'EXP');
    await page.evaluate(() => {
      localStorage.removeItem('da:draft');
      localStorage.removeItem('da:lane-choice');
      localStorage.removeItem('da:settings');
    });

    // pengguna baru tanpa tim: dari menu, bukan dari URL yang sudah diketahui
    await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true });
    await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle2' });
    await page.evaluate(() => localStorage.removeItem('ca:workspace'));
    await page.reload({ waitUntil: 'networkidle2' });
    const tg = await page.evaluate(() => ({ r: Math.round(document.querySelector('.nav-toggle').getBoundingClientRect().right), vw: document.documentElement.clientWidth, iw: window.innerWidth, sw: document.documentElement.scrollWidth }));
    check('tombol Menu utuh di 360 px', tg.r <= 360 && tg.sw <= 360, JSON.stringify(tg));
    await page.click('.nav-toggle');
    await page.waitForSelector('.nav-drawer');
    const navOk = await page.$$eval('.nav-drawer a', (l) => l.map((a) => ({ t: a.textContent, r: Math.round(a.getBoundingClientRect().right) })));
    check('menu HP memuat semua halaman', navOk.length === 12 && navOk.every((a) => a.r <= 360), `${navOk.length} tautan`);
    await page.click('.nav-drawer a[href="#/papan"]');
    await page.waitForSelector('[aria-label="Judul papan baru"]');
    await fill(page, 'Judul papan baru', 'Papan pertama');
    await clickText(page, 'Buat papan');
    await page.waitForSelector('.board-svg', { timeout: 5000 });
    const fresh = await page.evaluate(() => {
      const r = document.querySelector('.board-svg').getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    });
    check('pengguna baru sampai ke papan lewat menu', fresh.w > 300 && Math.abs(fresh.w / fresh.h - 2000 / 1334) < 0.05, JSON.stringify(fresh));
    await page.setViewport({ width: 1280, height: 900 });

    check('tidak ada error JavaScript', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    // koneksi keep-alive service worker bisa menahan penutupan server; jangan biarkan proses menggantung
    await Promise.race([browser.close(), wait(3000)]);
    server.httpServer.closeAllConnections?.();
    await Promise.race([new Promise((r) => server.httpServer.close(r)), wait(2000)]);
  }
  const failed = results.filter((x) => !x).length;
  console.log(failed ? `${failed} pemeriksaan GAGAL dari ${results.length}` : `Lolos: ${results.length} pemeriksaan.`);
  process.exitCode = failed ? 1 : 0;
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (e) => {
    console.error(e.message);
    process.exit(1);
  },
);
