// Agregat per tim untuk fitur Scouting. Liquipedia tidak mencatat pemain per hero, jadi data berhenti di tingkat tim.

/** Nama yang berbeda untuk tim yang sama, atau penulisan yang rusak oleh huruf kecil di wikitext. */
export const TEAM_ALIASES = {
  'Aurora Gaming PH': 'Aurora PH',
  'ONIC Philippines': 'ONIC PH',
  'Ap.bren': 'AP.Bren',
  'Ac Esports': 'AC Esports',
  Ig: 'IG',
};
export const canonicalTeam = (name) => TEAM_ALIASES[name] ?? name;

/**
 * Ban pada pro_bans dicatat sebagai ban yang DIBUAT tim itu: di MPL ID S17 game 2, t1b memuat hero
 * yang dipakai tim 2 di game 1. Jadi `bans` = ban buatan tim, `bannedBy` = ban lawan terhadap tim.
 */
export function aggregateTeams(db) {
  const games = db
    .prepare(
      `SELECT g.id, m.region, m.season, m.match_date AS date, m.team1, m.team2, g.team1_side AS side1, g.team2_side AS side2, g.winner
       FROM pro_games g JOIN pro_matches m ON m.id = g.match_id`,
    )
    .all();
  const picksOf = new Map();
  for (const p of db.prepare('SELECT game_id, team, hero_id FROM pro_picks WHERE hero_id IS NOT NULL').all()) {
    (picksOf.get(p.game_id) ?? picksOf.set(p.game_id, []).get(p.game_id)).push(p);
  }
  const bansOf = new Map();
  for (const b of db.prepare('SELECT game_id, team, hero_id FROM pro_bans WHERE hero_id IS NOT NULL').all()) {
    (bansOf.get(b.game_id) ?? bansOf.set(b.game_id, []).get(b.game_id)).push(b);
  }

  const teams = new Map();
  const entry = (g, name) => {
    const key = `${g.region}|${g.season}|${name}`;
    if (!teams.has(key)) {
      teams.set(key, { region: g.region, season: g.season, team: name, games: 0, wins: 0, blue: [0, 0], red: [0, 0], lastDate: null, picks: {}, bans: {}, bannedBy: {} });
    }
    return teams.get(key);
  };

  for (const g of games) {
    for (const side of [1, 2]) {
      const e = entry(g, canonicalTeam(side === 1 ? g.team1 : g.team2));
      const won = g.winner === side;
      e.games++;
      if (won) e.wins++;
      const color = side === 1 ? g.side1 : g.side2;
      if (color === 'blue' || color === 'red') {
        e[color][0]++;
        if (won) e[color][1]++;
      }
      if (g.date && (!e.lastDate || g.date > e.lastDate)) e.lastDate = g.date;
      for (const p of picksOf.get(g.id) ?? []) {
        if (p.team !== side) continue;
        const t = (e.picks[p.hero_id] ??= [0, 0]);
        t[0]++;
        if (won) t[1]++;
      }
      for (const b of bansOf.get(g.id) ?? []) {
        const target = b.team === side ? e.bans : e.bannedBy;
        target[b.hero_id] = (target[b.hero_id] ?? 0) + 1;
      }
    }
  }
  return [...teams.values()].sort((a, b) => a.region.localeCompare(b.region) || b.season - a.season || a.team.localeCompare(b.team));
}
