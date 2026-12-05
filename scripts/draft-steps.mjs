// Input manual urutan draft per game MPL (dari VOD). Tidak ada sumber gratis yang menyediakan urutan giliran.
//
//   node scripts/draft-steps.mjs list [--region=ID] [--season=17]     daftar game + jumlah langkah
//   node scripts/draft-steps.mjs template <gameId>                    cetak kerangka JSON berisi pick/ban game itu
//   node scripts/draft-steps.mjs import <file.json>                   impor (validasi dulu, lalu upsert)
//   node scripts/draft-steps.mjs show <gameId>
//
// Format JSON: {"game": 123, "steps": [{"team":1,"action":"ban","hero":"Fanny"}, ...]}  atau array berisi objek itu.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHeroIndex } from './lib/heroes.mjs';
import { listGames, openDb, saveDraftSteps } from './lib/pro-db.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [cmd, arg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const db = openDb(path.resolve(ROOT, process.env.PRO_DB_PATH ?? 'data/pro.sqlite'));

async function heroIndex() {
  const heroes = JSON.parse(await readFile(path.join(ROOT, 'public/data/heroes.json'), 'utf8')).heroes;
  return buildHeroIndex(heroes);
}

try {
  if (cmd === 'list') {
    for (const g of listGames(db, { region: flags.region?.toUpperCase(), season: flags.season ? Number(flags.season) : undefined })) {
      console.log(`#${g.id}\t${g.region} S${g.season} ${g.stage}\t${g.date ?? '-'}\t${g.team1} vs ${g.team2} G${g.game_no}\tlangkah: ${g.steps}`);
    }
  } else if (cmd === 'template') {
    const id = Number(arg);
    const rows = (t) => db.prepare(`SELECT team, slot, hero_raw FROM ${t} WHERE game_id = ? ORDER BY team, slot`).all(id);
    const steps = [
      ...rows('pro_bans').map((r) => ({ team: r.team, action: 'ban', hero: r.hero_raw })),
      ...rows('pro_picks').map((r) => ({ team: r.team, action: 'pick', hero: r.hero_raw })),
    ];
    if (!steps.length) throw new Error(`Game ${id} tidak punya pick/ban`);
    console.log(JSON.stringify({ game: id, note: 'Urutkan "steps" sesuai urutan giliran di VOD', steps }, null, 2));
  } else if (cmd === 'show') {
    const rows = db.prepare('SELECT step_no, team, action, hero_raw FROM pro_draft_steps WHERE game_id = ? ORDER BY step_no').all(Number(arg));
    rows.forEach((r) => console.log(`${r.step_no}. tim ${r.team} ${r.action} ${r.hero_raw}`));
    if (!rows.length) console.log('Belum ada urutan draft untuk game ini.');
  } else if (cmd === 'import') {
    const data = JSON.parse(await readFile(arg, 'utf8'));
    const index = await heroIndex();
    let n = 0;
    for (const item of Array.isArray(data) ? data : [data]) {
      n += saveDraftSteps(db, item.game, item.steps, index) > 0 ? 1 : 0;
    }
    console.log(`${n} game diimpor.`);
  } else {
    console.log('Perintah: list | template <gameId> | show <gameId> | import <file.json>');
    process.exitCode = 1;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  db.close();
}
