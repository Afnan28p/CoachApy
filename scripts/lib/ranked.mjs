// Adapter statistik ranked: Rone Arena (utama) dan MLBBHub (cadangan) -> format snapshot yang sama.
// Format snapshot: { stats: {id:[pickRate, banRate, winRate]}, counter: {a:{b:adv}}, synergy: {a:{b:v}} }
// Semua rate berupa pecahan (0.054 = 5,4%).
import { getJson, pool } from './http.mjs';

export const RONE_BASE = process.env.RONE_API_BASE ?? 'https://arena.rone.dev/api';
export const MLBBHUB_BASE = process.env.MLBBHUB_API_BASE ?? 'https://mlbbhub.com/api';
export const CLIENT_UA = process.env.RANKED_USER_AGENT ?? 'MLBBDraftAssistant/1.0';

/** Tier yang benar-benar diterima MLBBHub (diverifikasi: nilai lain diam-diam dijawab sebagai "all"). */
export const MLBBHUB_RANKS = ['all', 'epic', 'legend', 'mythic'];

const round = (n) => Math.round(n * 10000) / 10000;

export class SourceUnavailable extends Error {
  constructor(source, message) {
    super(`[${source}] ${message}`);
    this.source = source;
  }
}

/* ------------------------------ Normalisasi murni ------------------------------ */

/** Nama hero -> slug gaya MLBBHub ("Yi Sun-shin" -> "yi-sun-shin"). */
export function slugify(name) {
  return String(name)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildSlugMaps(heroes) {
  const slugToId = new Map();
  const idToSlug = new Map();
  for (const h of heroes) {
    const s = slugify(h.name);
    slugToId.set(s, h.id);
    idToSlug.set(h.id, s);
  }
  return { slugToId, idToSlug };
}

/** Respons Rone `/heroes/rank` -> stats. */
export function normalizeRoneRank(data) {
  const stats = {};
  for (const r of data?.records ?? []) {
    const d = r.data;
    if (d?.main_heroid == null) continue;
    stats[d.main_heroid] = [
      round(d.main_hero_appearance_rate ?? 0),
      round(d.main_hero_ban_rate ?? 0),
      round(d.main_hero_win_rate ?? 0.5),
    ];
  }
  return stats;
}

/** Menambahkan counter/sinergi satu hero (Rone) ke matriks sparse. */
export function addRoneHero(counter, synergy, id, c, s) {
  const put = (m, a, b, v) => {
    if (!v) return;
    (m[a] ??= {})[b] = round(v);
  };
  // sub_hero = hero yang meng-counter id (+); sub_hero_last = hero yang di-counter id (-).
  for (const e of c?.sub_hero ?? []) put(counter, e.heroid, id, e.increase_win_rate);
  for (const e of c?.sub_hero_last ?? []) put(counter, id, e.heroid, -e.increase_win_rate);
  for (const e of s?.sub_hero ?? []) put(synergy, id, e.heroid, e.increase_win_rate);
  for (const e of s?.sub_hero_last ?? []) put(synergy, id, e.heroid, e.increase_win_rate);
}

/** Respons MLBBHub `/stats` -> stats. Menolak tier/periode yang diganti diam-diam oleh server. */
export function normalizeMlbbhubStats(json, slugToId, { rank, days }) {
  if (!json || !Array.isArray(json.heroes)) throw new SourceUnavailable('mlbbhub', 'bentuk respons tidak dikenal');
  if (json.rank !== rank) {
    throw new SourceUnavailable('mlbbhub', `tier "${rank}" tidak didukung (server menjawab "${json.rank}")`);
  }
  if (String(json.period) !== String(days)) {
    throw new SourceUnavailable('mlbbhub', `periode ${days} hari tidak tersedia (server menjawab ${json.period})`);
  }
  if (json.available === false) throw new SourceUnavailable('mlbbhub', 'data belum tersedia');
  const stats = {};
  const unmatched = [];
  for (const h of json.heroes) {
    const id = slugToId.get(h.slug);
    if (id === undefined) {
      unmatched.push(h.slug);
      continue;
    }
    stats[id] = [round(h.pickRate / 100), round(h.banRate / 100), round(h.winRate / 100)];
  }
  return { stats, unmatched, lastUpdated: json.lastUpdated, stale: json.stale === true };
}

/** Respons MLBBHub `/stats/{slug}?matchups=true` -> counter (bestMatchups = sub_hero, worstMatchups = sub_hero_last). */
export function addMlbbhubMatchups(counter, id, json) {
  const put = (a, b, v) => {
    if (!v) return;
    (counter[a] ??= {})[b] = round(v);
  };
  for (const e of json?.matchups?.bestMatchups ?? []) put(e.heroId, id, e.increaseWinRate);
  for (const e of json?.matchups?.worstMatchups ?? []) put(id, e.heroId, -e.increaseWinRate);
}

/** Apakah respons Rone menandakan server sedang `limited` / `maintenance`? */
export function roneLooksUnavailable(json) {
  if (!json || typeof json !== 'object') return false;
  const flag = String(json.status ?? json.data?.status ?? json.detail ?? json.message ?? '').toLowerCase();
  return /\b(limited|maintenance)\b/.test(flag) || (typeof json.code === 'number' && json.code !== 0);
}

/* ------------------------------ Pengambil data ------------------------------ */

async function roneGet(path) {
  const json = await getJson(`${RONE_BASE}${path}`, { headers: { 'User-Agent': CLIENT_UA }, retries: 3 });
  if (roneLooksUnavailable(json)) throw new SourceUnavailable('rone', `server tidak siap (${json.message ?? json.status ?? json.code})`);
  return json.data;
}

export async function fetchRoneCatalog() {
  const [catalog, positions] = await Promise.all([roneGet('/heroes?size=200'), roneGet('/heroes/positions?size=200')]);
  return { catalog, positions };
}
export const fetchRonePatch = () => roneGet('/academy/meta/version');

export async function fetchRoneSnapshot(heroes, rank, days, { concurrency = 4, maxFailRatio = 0.1 } = {}) {
  const stats = normalizeRoneRank(await roneGet(`/heroes/rank?days=${days}&rank=${rank}&sort_field=pick_rate&size=200`));
  const counter = {};
  const synergy = {};
  const failed = [];
  await pool(
    heroes.map((h) => h.id),
    async (id) => {
      try {
        const [c, s] = await Promise.all([
          roneGet(`/heroes/${id}/counters?days=${days}&rank=${rank}`),
          roneGet(`/heroes/${id}/compatibility?days=${days}&rank=${rank}`),
        ]);
        addRoneHero(counter, synergy, id, c.records?.[0]?.data, s.records?.[0]?.data);
      } catch {
        failed.push(id);
      }
    },
    concurrency,
  );
  if (failed.length > heroes.length * maxFailRatio) {
    throw new SourceUnavailable('rone', `${failed.length} hero gagal diambil`);
  }
  return { source: 'rone', stats, counter, synergy, synergySource: 'rone', failed };
}

async function mlbbhubGet(path) {
  return getJson(`${MLBBHUB_BASE}${path}`, { headers: { 'User-Agent': CLIENT_UA, 'Accept-Encoding': 'gzip' }, retries: 2 });
}

/**
 * Cadangan: statistik + matchup dari MLBBHub. MLBBHub tidak punya data sinergi,
 * jadi sinergi dibawa dari snapshot sebelumnya (jika ada) dan ditandai `carried`.
 */
export async function fetchMlbbhubSnapshot(heroes, rank, days, { previous, concurrency = 3, maxFailRatio = 0.1 } = {}) {
  if (!MLBBHUB_RANKS.includes(rank)) {
    throw new SourceUnavailable('mlbbhub', `tier "${rank}" tidak tersedia di MLBBHub`);
  }
  const { slugToId, idToSlug } = buildSlugMaps(heroes);
  const raw = await mlbbhubGet(`/stats?rank=${rank}&period=${days}&limit=300`);
  const { stats, unmatched, lastUpdated, stale } = normalizeMlbbhubStats(raw, slugToId, { rank, days });
  if (Object.keys(stats).length < 100) throw new SourceUnavailable('mlbbhub', 'terlalu sedikit hero yang cocok');

  const counter = {};
  const failed = [];
  await pool(
    heroes.map((h) => h.id),
    async (id) => {
      try {
        const j = await mlbbhubGet(`/stats/${idToSlug.get(id)}?rank=${rank}&matchups=true`);
        addMlbbhubMatchups(counter, id, j);
      } catch {
        failed.push(id);
      }
    },
    concurrency,
  );
  if (failed.length > heroes.length * maxFailRatio) {
    throw new SourceUnavailable('mlbbhub', `${failed.length} hero gagal diambil matchup-nya`);
  }
  return {
    source: 'mlbbhub',
    stats,
    counter,
    synergy: previous?.synergy ?? {},
    synergySource: previous?.synergy ? 'carried' : 'none',
    failed,
    unmatched,
    sourceUpdatedAt: lastUpdated,
    sourceStale: stale,
  };
}
