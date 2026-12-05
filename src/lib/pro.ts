import type { ProEntry, ProFile, ProRegion, ProSeason, Snapshot } from '../types';

/** Bobot prior (game) untuk win rate: menahan hero dengan sampel kecil agar tidak 100% / 0%. */
const WIN_PRIOR_GAMES = 5;

export interface ProAggregate {
  stats: Snapshot['stats'];
  games: number;
  gamesWithBans: number;
  entries: ProEntry[];
  pageTitles: string[];
}

/** Pilih entri region-season sesuai filter. 'latest' = musim terbaru tiap region. */
export function selectEntries(file: ProFile, region: ProRegion, season: ProSeason): ProEntry[] {
  const byRegion = file.entries.filter((e) => region === 'all' || e.region === region);
  if (season === 'all') return byRegion;
  if (season === 'latest') {
    const latest = new Map<string, number>();
    for (const e of byRegion) latest.set(e.region, Math.max(latest.get(e.region) ?? 0, e.season));
    return byRegion.filter((e) => e.season === latest.get(e.region));
  }
  return byRegion.filter((e) => e.season === season);
}

/**
 * Ubah agregat MPL menjadi stats berformat ranked: [pick rate, ban rate, win rate] (pecahan).
 * pick rate = pick / game; ban rate = ban / game yang punya data ban; win rate diberi prior (50%).
 * Dengan begitu Contest Rate (pick + ban) = tingkat kehadiran hero di draft pro.
 */
export function aggregatePro(file: ProFile, region: ProRegion, season: ProSeason): ProAggregate {
  const entries = selectEntries(file, region, season);
  const games = entries.reduce((n, e) => n + e.games, 0);
  const gamesWithBans = entries.reduce((n, e) => n + e.gamesWithBans, 0);

  const sum = new Map<string, [number, number, number]>();
  for (const e of entries) {
    for (const [id, [p, b, w]] of Object.entries(e.h)) {
      const t = sum.get(id) ?? [0, 0, 0];
      t[0] += p;
      t[1] += b;
      t[2] += w;
      sum.set(id, t);
    }
  }
  const stats: Snapshot['stats'] = {};
  for (const [id, [p, b, w]] of sum) {
    stats[id] = [
      games ? p / games : 0,
      gamesWithBans ? b / gamesWithBans : 0,
      (w + WIN_PRIOR_GAMES * 0.5) / (p + WIN_PRIOR_GAMES),
    ];
  }

  const keys = new Set(entries.map((e) => `${e.region}|${e.season}`));
  const pageTitles = file.pages.filter((p) => keys.has(`${p.region}|${p.season}`)).map((p) => p.title);
  return { stats, games, gamesWithBans, entries, pageTitles };
}

export const liquipediaUrl = (title: string) => `https://liquipedia.net/mobilelegends/${title.replace(/ /g, '_')}`;

/** Peringatan data ban: kosong bila lengkap. */
export function banDataNote(a: Pick<ProAggregate, 'games' | 'gamesWithBans'>): string | null {
  if (a.games === 0) return null;
  if (a.gamesWithBans === 0) return 'Tanpa data ban untuk pilihan ini: Priority Pick hanya memakai pick rate.';
  if (a.gamesWithBans < a.games) return `Data ban tersedia untuk ${a.gamesWithBans} dari ${a.games} game.`;
  return null;
}
