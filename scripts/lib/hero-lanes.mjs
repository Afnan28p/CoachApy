// Pemakaian lane per hero dari data MPL. Liquipedia menulis pick tiap tim urut lane:
// t?h1 EXP, t?h2 Jungle, t?h3 Mid, t?h4 Gold, t?h5 Roam. Ini kebiasaan penulisan, bukan field resmi,
// jadi kecocokannya dengan lane resmi dihitung dan ikut diekspor (`agreement`).
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

export const SLOT_LANES = ['exp', 'jungle', 'mid', 'gold', 'roam'];

/** rows: [{hero_id, slot, n}] -> {heroId: {exp: n, ...}} */
export function laneCounts(rows) {
  const out = {};
  for (const r of rows) {
    const lane = SLOT_LANES[r.slot - 1];
    if (!lane || r.hero_id == null) continue;
    (out[r.hero_id] ??= {})[lane] = (out[r.hero_id][lane] ?? 0) + r.n;
  }
  return out;
}

/** Porsi pick yang slotnya sama dengan salah satu lane resmi hero. */
export function slotAgreement(rows, heroes) {
  const official = new Map(heroes.map((h) => [h.id, h.lanes]));
  let total = 0;
  let same = 0;
  for (const r of rows) {
    const lanes = official.get(r.hero_id);
    if (!lanes) continue;
    total += r.n;
    if (lanes.includes(SLOT_LANES[r.slot - 1])) same += r.n;
  }
  return total ? Math.round((same / total) * 1000) / 1000 : null;
}

export function buildHeroLanes(db, heroes) {
  const rows = db.prepare('SELECT hero_id, slot, COUNT(*) AS n FROM pro_picks WHERE hero_id IS NOT NULL GROUP BY hero_id, slot').all();
  const seasons = db.prepare('SELECT DISTINCT region, season FROM pro_matches ORDER BY region, season').all();
  return { generatedAt: new Date().toISOString(), seasons, agreement: slotAgreement(rows, heroes), pro: laneCounts(rows) };
}

export async function writeHeroLanes(db, heroes, outDir) {
  const body = buildHeroLanes(db, heroes);
  await writeFile(path.join(outDir, 'hero-lanes.json'), JSON.stringify(body));
  return body;
}
