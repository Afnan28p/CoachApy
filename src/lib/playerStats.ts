// Statistik pemain dari catatan scrim. Satu baris = satu scrim yang diisi coach untuk pemain itu.
import type { ScrimNote, TeamSpace } from './workspace';

export interface TrendPoint {
  scrimId: string;
  date: string;
  opponent: string;
  result: ScrimNote['result'];
  hero?: number;
  k: number;
  d: number;
  a: number;
  kda: number;
}

export interface PlayerSummary {
  scrims: number;
  wins: number;
  losses: number;
  draws: number;
  avg: { k: number; d: number; a: number };
  /** (K + A) / D dari total; D nol dihitung 1 */
  kda: number | null;
  heroes: { hero: number; scrims: number; wins: number }[];
  trend: TrendPoint[];
}

export const kdaOf = (k: number, d: number, a: number) => (k + a) / Math.max(d, 1);

export function playerSummary(team: TeamSpace, memberId: string): PlayerSummary {
  const trend: TrendPoint[] = team.scrims
    .flatMap((s) => {
      const l = s.playerStats[memberId];
      return l ? [{ scrimId: s.id, date: s.date, opponent: s.opponent, result: s.result, hero: l.hero, k: l.k, d: l.d, a: l.a, kda: kdaOf(l.k, l.d, l.a) }] : [];
    })
    .sort((x, y) => x.date.localeCompare(y.date));

  const n = trend.length;
  const sum = (key: 'k' | 'd' | 'a') => trend.reduce((t, p) => t + p[key], 0);
  const heroes = new Map<number, { hero: number; scrims: number; wins: number }>();
  for (const p of trend) {
    if (p.hero === undefined) continue;
    const h = heroes.get(p.hero) ?? { hero: p.hero, scrims: 0, wins: 0 };
    h.scrims++;
    if (p.result === 'win') h.wins++;
    heroes.set(p.hero, h);
  }
  return {
    scrims: n,
    wins: trend.filter((p) => p.result === 'win').length,
    losses: trend.filter((p) => p.result === 'loss').length,
    draws: trend.filter((p) => p.result === 'draw').length,
    avg: { k: n ? sum('k') / n : 0, d: n ? sum('d') / n : 0, a: n ? sum('a') / n : 0 },
    kda: n ? kdaOf(sum('k'), sum('d'), sum('a')) : null,
    heroes: [...heroes.values()].sort((x, y) => y.scrims - x.scrims || y.wins - x.wins),
    trend,
  };
}
