// Penyimpanan data pro MPL di SQLite (node:sqlite bawaan Node >= 22.13). Semua penulisan berupa upsert -> aman dijalankan ulang.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { resolveHero } from './heroes.mjs';

// createRequire: bundler/test runner (vite) tidak mengenal modul bawaan "node:sqlite" lewat import statis.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

export const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS pro_pages (
  title TEXT PRIMARY KEY, region TEXT NOT NULL, season INTEGER NOT NULL, stage TEXT NOT NULL,
  revid INTEGER, rev_timestamp TEXT, fetched_at TEXT, matches_count INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pro_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT, match_key TEXT NOT NULL UNIQUE,
  page_title TEXT NOT NULL REFERENCES pro_pages(title) ON DELETE CASCADE,
  tournament TEXT NOT NULL, region TEXT NOT NULL, season INTEGER NOT NULL, stage TEXT NOT NULL,
  match_date TEXT, team1 TEXT NOT NULL, team2 TEXT NOT NULL, bestof INTEGER, score1 INTEGER, score2 INTEGER
);
CREATE TABLE IF NOT EXISTS pro_games (
  id INTEGER PRIMARY KEY AUTOINCREMENT, match_id INTEGER NOT NULL REFERENCES pro_matches(id) ON DELETE CASCADE,
  game_no INTEGER NOT NULL, team1_side TEXT, team2_side TEXT, winner INTEGER, duration_sec INTEGER, vod TEXT,
  UNIQUE(match_id, game_no)
);
CREATE TABLE IF NOT EXISTS pro_picks (
  game_id INTEGER NOT NULL REFERENCES pro_games(id) ON DELETE CASCADE,
  team INTEGER NOT NULL, slot INTEGER NOT NULL, hero_id INTEGER, hero_raw TEXT NOT NULL, position TEXT,
  PRIMARY KEY (game_id, team, slot)
);
CREATE TABLE IF NOT EXISTS pro_bans (
  game_id INTEGER NOT NULL REFERENCES pro_games(id) ON DELETE CASCADE,
  team INTEGER NOT NULL, slot INTEGER NOT NULL, hero_id INTEGER, hero_raw TEXT NOT NULL,
  PRIMARY KEY (game_id, team, slot)
);
CREATE TABLE IF NOT EXISTS pro_draft_steps (
  game_id INTEGER NOT NULL REFERENCES pro_games(id) ON DELETE CASCADE,
  step_no INTEGER NOT NULL, team INTEGER NOT NULL, action TEXT NOT NULL CHECK (action IN ('ban','pick')),
  hero_id INTEGER, hero_raw TEXT NOT NULL,
  PRIMARY KEY (game_id, step_no)
);
CREATE INDEX IF NOT EXISTS idx_games_match ON pro_games(match_id);
CREATE INDEX IF NOT EXISTS idx_matches_ts ON pro_matches(region, season);
`;

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  return db;
}

const tx = (db, fn) => {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
};

/** Revisi yang sudah tersimpan untuk sebuah halaman (null jika belum ada). */
export const storedRevision = (db, title) =>
  db.prepare('SELECT revid, rev_timestamp FROM pro_pages WHERE title = ?').get(title) ?? null;

/**
 * Simpan hasil parse satu halaman (idempoten). Game yang sudah ada dipertahankan id-nya
 * (sehingga pro_draft_steps tetap tertaut); pick/ban game diganti utuh.
 * Match yang tidak lagi muncul di halaman dihapus (beserta game/pick/ban/steps lewat cascade).
 */
export function savePage(db, parsed, { revid, revTimestamp, heroIndex }) {
  const unresolved = new Map();
  const hid = (raw) => {
    const id = resolveHero(raw, heroIndex);
    if (id === null) unresolved.set(raw, (unresolved.get(raw) ?? 0) + 1);
    return id;
  };

  tx(db, () => {
    db.prepare(
      `INSERT INTO pro_pages (title, region, season, stage, revid, rev_timestamp, fetched_at, matches_count)
       VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT(title) DO UPDATE SET region=excluded.region, season=excluded.season, stage=excluded.stage,
         revid=excluded.revid, rev_timestamp=excluded.rev_timestamp, fetched_at=excluded.fetched_at, matches_count=excluded.matches_count`,
    ).run(parsed.title, parsed.region, parsed.season, parsed.stage, revid ?? null, revTimestamp ?? null, new Date().toISOString(), parsed.matches.length);

    const upMatch = db.prepare(
      `INSERT INTO pro_matches (match_key, page_title, tournament, region, season, stage, match_date, team1, team2, bestof, score1, score2)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(match_key) DO UPDATE SET match_date=excluded.match_date, bestof=excluded.bestof, score1=excluded.score1, score2=excluded.score2
       RETURNING id`,
    );
    const upGame = db.prepare(
      `INSERT INTO pro_games (match_id, game_no, team1_side, team2_side, winner, duration_sec, vod) VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(match_id, game_no) DO UPDATE SET team1_side=excluded.team1_side, team2_side=excluded.team2_side,
         winner=excluded.winner, duration_sec=excluded.duration_sec, vod=excluded.vod
       RETURNING id`,
    );
    const insPick = db.prepare('INSERT INTO pro_picks (game_id, team, slot, hero_id, hero_raw) VALUES (?,?,?,?,?)');
    const insBan = db.prepare('INSERT INTO pro_bans (game_id, team, slot, hero_id, hero_raw) VALUES (?,?,?,?,?)');

    const keep = [];
    for (const m of parsed.matches) {
      const mid = upMatch.get(m.key, parsed.title, parsed.title, parsed.region, parsed.season, parsed.stage, m.date, m.team1, m.team2, m.bestof, m.score1, m.score2).id;
      keep.push(m.key);
      const gameNos = [];
      for (const g of m.games) {
        const gid = upGame.get(mid, g.gameNo, g.side1, g.side2, g.winner, g.durationSec, g.vod).id;
        gameNos.push(g.gameNo);
        db.prepare('DELETE FROM pro_picks WHERE game_id = ?').run(gid);
        db.prepare('DELETE FROM pro_bans WHERE game_id = ?').run(gid);
        for (const team of [1, 2]) {
          for (const p of g.picks[team]) insPick.run(gid, team, p.slot, hid(p.raw), p.raw);
          for (const b of g.bans[team]) insBan.run(gid, team, b.slot, hid(b.raw), b.raw);
        }
      }
      // game yang tidak lagi ada di halaman
      db.prepare(`DELETE FROM pro_games WHERE match_id = ? AND game_no NOT IN (${gameNos.map(() => '?').join(',') || 'NULL'})`).run(mid, ...gameNos);
    }
    const existing = db.prepare('SELECT match_key FROM pro_matches WHERE page_title = ?').all(parsed.title);
    for (const { match_key } of existing) {
      if (!keep.includes(match_key)) db.prepare('DELETE FROM pro_matches WHERE match_key = ?').run(match_key);
    }
  });
  return { unresolved };
}

/** Isi ulang hero_id yang masih NULL (mis. setelah alias/katalog hero diperbarui). */
export function reresolveHeroes(db, heroIndex) {
  let n = 0;
  tx(db, () => {
    for (const table of ['pro_picks', 'pro_bans', 'pro_draft_steps']) {
      const rows = db.prepare(`SELECT rowid AS rid, hero_raw FROM ${table} WHERE hero_id IS NULL`).all();
      for (const r of rows) {
        const id = resolveHero(r.hero_raw, heroIndex);
        if (id !== null) {
          db.prepare(`UPDATE ${table} SET hero_id = ? WHERE rowid = ?`).run(id, r.rid);
          n++;
        }
      }
    }
  });
  return n;
}

/**
 * Agregat per (region, season) untuk diekspor ke web.
 * h[id] = [pick, ban, menang saat dipick]; gamesWithBans = jumlah game yang punya data ban.
 */
export function aggregate(db) {
  const rows = db
    .prepare(
      `SELECT m.region, m.season,
         COUNT(DISTINCT g.id) AS games,
         COUNT(DISTINCT CASE WHEN EXISTS (SELECT 1 FROM pro_bans b WHERE b.game_id = g.id) THEN g.id END) AS games_with_bans,
         COUNT(DISTINCT m.page_title) AS pages,
         MAX(m.match_date) AS last_date
       FROM pro_matches m JOIN pro_games g ON g.match_id = m.id
       GROUP BY m.region, m.season ORDER BY m.region, m.season`,
    )
    .all();
  const picks = db.prepare(
    `SELECT m.region, m.season, p.hero_id AS id, COUNT(*) AS n,
       SUM(CASE WHEN g.winner = p.team THEN 1 ELSE 0 END) AS wins
     FROM pro_picks p JOIN pro_games g ON g.id = p.game_id JOIN pro_matches m ON m.id = g.match_id
     WHERE p.hero_id IS NOT NULL GROUP BY m.region, m.season, p.hero_id`,
  ).all();
  const bans = db.prepare(
    `SELECT m.region, m.season, b.hero_id AS id, COUNT(*) AS n
     FROM pro_bans b JOIN pro_games g ON g.id = b.game_id JOIN pro_matches m ON m.id = g.match_id
     WHERE b.hero_id IS NOT NULL GROUP BY m.region, m.season, b.hero_id`,
  ).all();
  const pages = db.prepare('SELECT title, region, season, stage, revid, rev_timestamp FROM pro_pages ORDER BY region, season, title').all();

  const byKey = new Map(rows.map((r) => [`${r.region}|${r.season}`, { region: r.region, season: r.season, games: r.games, gamesWithBans: r.games_with_bans, lastDate: r.last_date, h: {} }]));
  for (const p of picks) {
    const e = byKey.get(`${p.region}|${p.season}`);
    if (e) (e.h[p.id] ??= [0, 0, 0]), (e.h[p.id][0] = p.n), (e.h[p.id][2] = p.wins);
  }
  for (const b of bans) {
    const e = byKey.get(`${b.region}|${b.season}`);
    if (e) (e.h[b.id] ??= [0, 0, 0]), (e.h[b.id][1] = b.n);
  }
  const unresolved = db
    .prepare(
      `SELECT hero_raw, COUNT(*) AS n FROM (SELECT hero_raw FROM pro_picks WHERE hero_id IS NULL UNION ALL SELECT hero_raw FROM pro_bans WHERE hero_id IS NULL)
       GROUP BY hero_raw ORDER BY n DESC`,
    )
    .all();
  return { entries: [...byKey.values()], pages, unresolved };
}

/* ---------------------------- Urutan draft manual ---------------------------- */

export function listGames(db, { region, season } = {}) {
  const where = [];
  const args = [];
  if (region) (where.push('m.region = ?'), args.push(region));
  if (season) (where.push('m.season = ?'), args.push(season));
  return db
    .prepare(
      `SELECT g.id, m.region, m.season, m.stage, m.match_date AS date, m.team1, m.team2, g.game_no,
         (SELECT COUNT(*) FROM pro_draft_steps s WHERE s.game_id = g.id) AS steps
       FROM pro_games g JOIN pro_matches m ON m.id = g.match_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY m.match_date DESC, g.id DESC LIMIT 200`,
    )
    .all(...args);
}

/**
 * Simpan urutan draft satu game. steps: [{team:1|2, action:'ban'|'pick', hero:'Nama'}] berurutan.
 * Divalidasi: game harus ada, hero dikenal, tiap hero muncul sekali, dan himpunan hero cocok dengan pick/ban game tsb.
 */
export function saveDraftSteps(db, gameId, steps, heroIndex) {
  const game = db.prepare('SELECT id FROM pro_games WHERE id = ?').get(gameId);
  if (!game) throw new Error(`Game ${gameId} tidak ada di pro_games`);
  const errors = [];
  const resolved = steps.map((s, i) => {
    if (![1, 2].includes(s.team)) errors.push(`langkah ${i + 1}: team harus 1 atau 2`);
    if (!['ban', 'pick'].includes(s.action)) errors.push(`langkah ${i + 1}: action harus ban/pick`);
    const id = resolveHero(s.hero ?? '', heroIndex);
    if (id === null) errors.push(`langkah ${i + 1}: hero "${s.hero}" tidak dikenal`);
    return { ...s, id };
  });
  const ids = resolved.map((r) => r.id).filter((x) => x !== null);
  if (new Set(ids).size !== ids.length) errors.push('ada hero yang muncul lebih dari sekali');

  const expectPick = new Set(db.prepare('SELECT team, hero_id FROM pro_picks WHERE game_id = ? AND hero_id IS NOT NULL').all(gameId).map((r) => `pick:${r.team}:${r.hero_id}`));
  const expectBan = new Set(db.prepare('SELECT team, hero_id FROM pro_bans WHERE game_id = ? AND hero_id IS NOT NULL').all(gameId).map((r) => `ban:${r.team}:${r.hero_id}`));
  const got = new Set(resolved.filter((r) => r.id !== null).map((r) => `${r.action}:${r.team}:${r.id}`));
  for (const k of got) if (!expectPick.has(k) && !expectBan.has(k)) errors.push(`${k} tidak cocok dengan pick/ban game ini`);
  if (errors.length) throw new Error(errors.join('; '));

  tx(db, () => {
    db.prepare('DELETE FROM pro_draft_steps WHERE game_id = ?').run(gameId);
    const ins = db.prepare('INSERT INTO pro_draft_steps (game_id, step_no, team, action, hero_id, hero_raw) VALUES (?,?,?,?,?,?)');
    resolved.forEach((r, i) => ins.run(gameId, i + 1, r.team, r.action, r.id, r.hero));
  });
  return resolved.length;
}
