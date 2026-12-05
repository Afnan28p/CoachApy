// Job terjadwal: statistik ranked -> snapshot statis di public/data.
// Sumber utama Rone Arena; jika gagal/limited/503, tier itu diambil dari MLBBHub (hanya all/epic/legend/mythic).
// Pemakaian: node scripts/build-snapshot.mjs [--ranks=all,epic,legend,mythic,honor,glory] [--days=7]
//            [--concurrency=4] [--source=auto|rone|mlbbhub]
// Jika semua sumber gagal untuk sebuah tier, snapshot lama TIDAK ditimpa.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchMlbbhubSnapshot,
  fetchRoneCatalog,
  fetchRonePatch,
  fetchRoneSnapshot,
} from './lib/ranked.mjs';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/data');

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? 'true']),
);
const RANKS = (args.ranks ?? 'all,epic,legend,mythic,honor,glory').split(',');
const DAYS = (args.days ?? '7').split(',').map(Number);
const CONCURRENCY = Number(args.concurrency ?? 4);
const SOURCE = args.source ?? 'auto';
const MIN_HEROES = 100;

const LANE_KEYS = [
  ['exp', 'exp'],
  ['mid', 'mid'],
  ['roam', 'roam'],
  ['jungle', 'jungle'],
  ['gold', 'gold'],
];
const ROLE_KEYS = ['tank', 'fighter', 'assassin', 'mage', 'marksman', 'support'];

const matchKey = (title, table) => {
  const t = String(title ?? '').toLowerCase();
  const hit = table.find(([needle]) => t.includes(needle));
  return hit ? hit[1] : null;
};

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function buildHeroes() {
  const { catalog, positions } = await fetchRoneCatalog();
  const version = await fetchRonePatch().catch(() => null);

  const pos = new Map();
  for (const r of positions.records) {
    const d = r.data;
    const hd = d.hero?.data ?? {};
    const lanes = (hd.roadsort ?? []).map((x) => matchKey(x?.data?.road_sort_title, LANE_KEYS)).filter(Boolean);
    const roles = (hd.sortid ?? [])
      .map((x) => String(x?.data?.sort_title ?? '').toLowerCase())
      .filter((x) => ROLE_KEYS.includes(x));
    pos.set(d.hero_id, { lanes: [...new Set(lanes)], roles: [...new Set(roles)] });
  }

  const heroes = catalog.records.map((r) => {
    const d = r.data;
    const p = pos.get(d.hero_id) ?? { lanes: [], roles: [] };
    const rel = d.relation ?? {};
    return {
      id: d.hero_id,
      name: d.hero?.data?.name ?? `Hero ${d.hero_id}`,
      head: d.hero?.data?.head ?? '',
      roles: p.roles,
      lanes: p.lanes,
      assist: rel.assist?.target_hero_id ?? [],
      strong: rel.strong?.target_hero_id ?? [],
      weak: rel.weak?.target_hero_id ?? [],
    };
  });

  let patch = 'tidak diketahui';
  const vrecs = version?.records ?? [];
  if (vrecs.length) {
    const latest = [...vrecs].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0];
    patch = latest?.data?.game_version ?? patch;
  }
  return { heroes, patch, fresh: true };
}

/** Katalog hero dari Rone; jika Rone mati, pakai heroes.json terakhir (MLBBHub tidak punya katalog lengkap). */
async function loadHeroes() {
  try {
    const r = await buildHeroes();
    if (r.heroes.length < MIN_HEROES) throw new Error(`hanya ${r.heroes.length} hero`);
    return r;
  } catch (e) {
    const old = await readJson(path.join(OUT, 'heroes.json'));
    if (old?.heroes?.length >= MIN_HEROES) {
      console.error(`Katalog Rone gagal (${e.message}); memakai heroes.json terakhir (${old.generatedAt}).`);
      return { heroes: old.heroes, patch: old.patch, fresh: false, generatedAt: old.generatedAt };
    }
    throw new Error(`Katalog hero tidak tersedia: ${e.message}`);
  }
}

async function fetchTier(heroes, rank, days, previous) {
  const errors = [];
  const tryRone = SOURCE === 'auto' || SOURCE === 'rone';
  const tryHub = SOURCE === 'auto' || SOURCE === 'mlbbhub';
  if (tryRone) {
    try {
      const s = await fetchRoneSnapshot(heroes, rank, days, { concurrency: CONCURRENCY });
      if (Object.keys(s.stats).length < MIN_HEROES) throw new Error(`statistik hanya ${Object.keys(s.stats).length} hero`);
      return s;
    } catch (e) {
      errors.push(e.message);
      if (tryHub) console.error(`  Rone gagal untuk ${rank}/${days}d: ${e.message} -> mencoba MLBBHub`);
    }
  }
  if (tryHub) {
    try {
      return await fetchMlbbhubSnapshot(heroes, rank, days, { previous, concurrency: Math.min(CONCURRENCY, 3) });
    } catch (e) {
      errors.push(e.message);
    }
  }
  throw new Error(errors.join(' | '));
}

async function main() {
  await mkdir(OUT, { recursive: true });
  console.log(`tier: ${RANKS.join(',')} | hari: ${DAYS.join(',')} | sumber: ${SOURCE}`);

  const { heroes, patch, fresh, generatedAt: heroesAt } = await loadHeroes();
  console.log(`Hero: ${heroes.length} | patch ${patch}${fresh ? '' : ' (dari cache)'}`);

  const generatedAt = new Date().toISOString();
  const manifestFile = path.join(OUT, 'manifest.json');
  const manifest = (await readJson(manifestFile)) ?? { snapshots: [] };
  let wrote = 0;

  for (const rank of RANKS) {
    for (const days of DAYS) {
      const label = `${rank}/${days}d`;
      const file = `snapshot-${rank}-${days}d.json`;
      try {
        const previous = await readJson(path.join(OUT, file));
        const snap = await fetchTier(heroes, rank, days, previous);
        const { failed, unmatched, sourceStale, ...body } = snap;
        await writeFile(path.join(OUT, file), JSON.stringify({ rank, days, patch, generatedAt, ...body }));
        manifest.snapshots = manifest.snapshots.filter((s) => !(s.rank === rank && s.days === days));
        manifest.snapshots.push({ rank, days, file, generatedAt, source: snap.source, synergySource: snap.synergySource });
        wrote++;
        const pairs = Object.values(snap.counter).reduce((n, o) => n + Object.keys(o).length, 0);
        console.log(
          `OK  ${label} [${snap.source}]: ${Object.keys(snap.stats).length} hero, ${pairs} counter, sinergi=${snap.synergySource}, ${failed.length} gagal` +
            (unmatched?.length ? `, slug tak cocok: ${unmatched.join(',')}` : '') +
            (sourceStale ? ' (sumber menandai data basi)' : ''),
        );
      } catch (e) {
        console.error(`GAGAL ${label}: ${e.message} — snapshot lama dipertahankan`);
      }
    }
  }

  if (wrote === 0 && manifest.snapshots.length === 0) throw new Error('Tidak ada snapshot yang berhasil dibuat');
  if (wrote > 0) {
    await writeFile(path.join(OUT, 'heroes.json'), JSON.stringify({ patch, generatedAt: fresh ? generatedAt : heroesAt, heroes }));
    manifest.patch = patch;
    manifest.generatedAt = generatedAt;
    await writeFile(manifestFile, JSON.stringify(manifest, null, 2));
  }
  console.log(`Selesai: ${wrote} snapshot ditulis.`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
