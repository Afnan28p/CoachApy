// Profil tim MPL dari public/data/pro/pro-teams.json.

export interface TeamProfile {
  region: 'ID' | 'PH' | 'MY';
  season: number;
  team: string;
  games: number;
  wins: number;
  /** [game, menang] */
  blue: [number, number];
  red: [number, number];
  lastDate: string | null;
  /** id hero -> [pick, menang] */
  picks: Record<string, [number, number]>;
  /** ban yang dibuat tim ini */
  bans: Record<string, number>;
  /** ban lawan terhadap tim ini */
  bannedBy: Record<string, number>;
}

export interface TeamsFile {
  generatedAt: string;
  teams: TeamProfile[];
  pages: { title: string; region: string; season: number; stage: string }[];
}

export interface HeroCount {
  id: number;
  count: number;
  /** porsi game tim yang memuat hero ini */
  rate: number;
  wins?: number;
}

/** Hero paling sering dipakai tim; urut dari jumlah pick, lalu jumlah menang. */
export function topPicks(t: TeamProfile, limit = 8): HeroCount[] {
  return Object.entries(t.picks)
    .map(([id, [n, w]]) => ({ id: Number(id), count: n, wins: w, rate: t.games ? n / t.games : 0 }))
    .sort((a, b) => b.count - a.count || (b.wins ?? 0) - (a.wins ?? 0) || a.id - b.id)
    .slice(0, limit);
}

export function topBans(map: Record<string, number>, games: number, limit = 8): HeroCount[] {
  return Object.entries(map)
    .map(([id, n]) => ({ id: Number(id), count: n, rate: games ? n / games : 0 }))
    .sort((a, b) => b.count - a.count || a.id - b.id)
    .slice(0, limit);
}

export const winRate = (games: number, wins: number) => (games ? wins / games : null);

/** Sampel di bawah ini ditandai, karena satu game saja sudah mengubah persentase banyak. */
export const SMALL_SAMPLE = 10;
