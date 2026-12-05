// Job data pro MPL (ID/PH/MY) dari Liquipedia -> SQLite (data/pro.sqlite) -> JSON statis (public/data/pro/pro-stats.json).
//
// Konfigurasi (environment variable, tidak ada yang hard-code):
//   LIQUIPEDIA_USER_AGENT  WAJIB, mis. "MLBBDraftAssistant/1.0 (kontak-kamu@domain.com)"
//   LIQUIPEDIA_API         default https://liquipedia.net/mobilelegends/api.php
//   MPL_REGIONS            default ID,PH,MY
//   MPL_SEASONS            "latest:2" (default) | "all" | "17,18"
//   MPL_STAGES             regex nama stage, default "Regular Season|Playoffs"
//   MPL_MIN_INTERVAL_MS    default 2000 (tidak boleh di bawah 2000)
//   PRO_DB_PATH            default data/pro.sqlite
//
// Flag: --force (abaikan cek revid)  --export-only  --sample=<judul halaman> (cetak satu match hasil parse, tanpa menulis DB)
//       --file=<path.wiki> --title=<judul> (parse file lokal; untuk --sample offline)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHeroIndex } from './lib/heroes.mjs';
import { LiquipediaClient } from './lib/liquipedia.mjs';
import { parseMplPage, parseTournamentTitle } from './lib/mpl-parser.mjs';
import { aggregate, openDb, reresolveHeroes, savePage, storedRevision } from './lib/pro-db.mjs';
import { aggregateTeams } from './lib/pro-teams.mjs';
import { writeHeroLanes } from './lib/hero-lanes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? 'true']),
);
const env = process.env;
const REGION_NAMES = { ID: 'Indonesia', PH: 'Philippines', MY: 'Malaysia' };
const REGIONS = (env.MPL_REGIONS ?? 'ID,PH,MY').split(',').map((s) => s.trim().toUpperCase());
const SEASONS = env.MPL_SEASONS ?? 'latest:2';
const STAGES = new RegExp(`^(${env.MPL_STAGES ?? 'Regular Season|Playoffs'})$`);
const DB_PATH = path.resolve(ROOT, env.PRO_DB_PATH ?? 'data/pro.sqlite');
const OUT = path.join(ROOT, 'public/data/pro');

function pickSeasons(titles, spec) {
  const bySeason = new Map();
  for (const t of titles) {
    const m = parseTournamentTitle(t);
    if (m && STAGES.test(m.stage)) (bySeason.get(m.season) ?? bySeason.set(m.season, []).get(m.season)).push(t);
  }
  const all = [...bySeason.keys()].sort((a, b) => b - a);
  let chosen;
  if (spec === 'all') chosen = all;
  else if (spec.startsWith('latest:')) chosen = all.slice(0, Number(spec.slice(7)) || 1);
  else chosen = spec.split(',').map(Number).filter((n) => bySeason.has(n));
  return chosen.flatMap((s) => bySeason.get(s));
}

async function loadHeroIndex() {
  const heroes = JSON.parse(await readFile(path.join(ROOT, 'public/data/heroes.json'), 'utf8')).heroes;
  return buildHeroIndex(heroes);
}

function printSample(parsed) {
  const m = parsed.matches[0];
  const g = m?.games[0];
  console.log(`${parsed.title}: ${parsed.matches.length} match, ${parsed.matches.reduce((n, x) => n + x.games.length, 0)} game`);
  if (!m) return;
  const raw = (l) => l.map((x) => x.raw);
  console.log(JSON.stringify({ ...m, games: [{ ...g, picks: { 1: raw(g.picks[1]), 2: raw(g.picks[2]) }, bans: { 1: raw(g.bans[1]), 2: raw(g.bans[2]) } }] }, null, 2));
}

async function exportJson(db) {
  const { entries, pages, unresolved } = aggregate(db);
  await mkdir(OUT, { recursive: true });
  const steps = db.prepare('SELECT COUNT(DISTINCT game_id) AS n FROM pro_draft_steps').get().n;
  const body = {
    generatedAt: new Date().toISOString(),
    attribution: 'Data pertandingan MPL dari Liquipedia, dilisensikan CC BY-SA 3.0',
    license: 'https://creativecommons.org/licenses/by-sa/3.0/',
    draftStepGames: steps,
    entries,
    pages,
  };
  await writeFile(path.join(OUT, 'pro-stats.json'), JSON.stringify(body));
  const teams = aggregateTeams(db);
  await writeFile(path.join(OUT, 'pro-teams.json'), JSON.stringify({ generatedAt: body.generatedAt, teams, pages }));
  const heroes = JSON.parse(await readFile(path.join(ROOT, 'public/data/heroes.json'), 'utf8')).heroes;
  const lanes = await writeHeroLanes(db, heroes, OUT);
  console.log(`Lane hero: ${Object.keys(lanes.pro).length} hero, slot cocok lane resmi ${Math.round((lanes.agreement ?? 0) * 100)}%`);
  const games = entries.reduce((n, e) => n + e.games, 0);
  console.log(`Ekspor: ${entries.length} region-season, ${games} game, ${teams.length} tim -> public/data/pro/`);
  if (unresolved.length) {
    console.warn(`Nama hero belum dikenal (${unresolved.length}): ${unresolved.slice(0, 15).map((u) => `${u.hero_raw}×${u.n}`).join(', ')}`);
    console.warn('Tambahkan ke ALIASES di scripts/lib/heroes.mjs lalu jalankan ulang.');
  }
}

async function main() {
  // Mode sample/offline: tidak menyentuh DB.
  if (args.file) {
    const title = args.title ?? args.sample;
    printSample(parseMplPage(await readFile(args.file, 'utf8'), title));
    return;
  }

  // ekspor ulang tidak menyentuh jaringan, jadi tidak butuh User-Agent
  if (args['export-only'] === 'true') {
    const db = openDb(DB_PATH);
    await exportJson(db);
    db.close();
    return;
  }

  const heroIndex = await loadHeroIndex();
  const client = new LiquipediaClient({
    apiUrl: env.LIQUIPEDIA_API,
    userAgent: env.LIQUIPEDIA_USER_AGENT,
    minIntervalMs: Number(env.MPL_MIN_INTERVAL_MS ?? 2000),
  });

  if (args.sample && args.sample !== 'true') {
    const { wikitext } = await client.wikitext(args.sample);
    printSample(parseMplPage(wikitext, args.sample));
    return;
  }

  const db = openDb(DB_PATH);
  if (args['export-only'] !== 'true') {
    let changed = 0;
    let checked = 0;
    for (const region of REGIONS) {
      const name = REGION_NAMES[region];
      if (!name) {
        console.warn(`Region tidak dikenal: ${region}`);
        continue;
      }
      const titles = pickSeasons(await client.listPages(`MPL/${name}/Season `), SEASONS);
      const live = await client.revisions(titles);
      console.log(`[${region}] ${titles.length} halaman terpilih`);
      for (const title of titles) {
        checked++;
        const rev = live.get(title);
        const stored = storedRevision(db, title);
        if (!args.force && stored && rev && stored.revid === rev.revid) continue; // tidak berubah
        try {
          const { wikitext, revid, timestamp } = await client.wikitext(title);
          const parsed = parseMplPage(wikitext, title);
          const { unresolved } = savePage(db, parsed, { revid, revTimestamp: timestamp, heroIndex });
          changed++;
          const games = parsed.matches.reduce((n, m) => n + m.games.length, 0);
          console.log(`  OK ${title}: ${parsed.matches.length} match, ${games} game, rev ${revid}${unresolved.size ? `, hero tak dikenal: ${[...unresolved.keys()].join(', ')}` : ''}`);
        } catch (e) {
          console.error(`  GAGAL ${title}: ${e.message}`);
        }
      }
    }
    const fixed = reresolveHeroes(db, heroIndex);
    console.log(`Selesai: ${checked} halaman dicek, ${changed} diperbarui, ${client.requests} request ke Liquipedia${fixed ? `, ${fixed} nama hero dipulihkan` : ''}.`);
  }
  await exportJson(db);
  db.close();
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
