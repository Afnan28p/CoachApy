import type { HeroesFile, Manifest, ProFile, Snapshot, Tier } from '../types';
import type { HeroLanesFile } from './lanes';

const BASE = import.meta.env.BASE_URL ?? './';
const LS_PREFIX = 'da:cache:';

async function fetchJson<T>(file: string): Promise<{ data: T; stale: boolean }> {
  const key = LS_PREFIX + file;
  try {
    const res = await fetch(`${BASE}data/${file}`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as T;
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      /* kuota penuh: abaikan, cache hanya cadangan */
    }
    return { data, stale: false };
  } catch (e) {
    const cached = localStorage.getItem(key);
    if (cached) return { data: JSON.parse(cached) as T, stale: true };
    throw e;
  }
}

export const loadManifest = () => fetchJson<Manifest>('manifest.json');
export const loadHeroes = () => fetchJson<HeroesFile>('heroes.json');
export const loadSnapshot = (file: string) => fetchJson<Snapshot>(file);
export const loadProStats = () => fetchJson<ProFile>('pro/pro-stats.json');
export const loadHeroLanes = () => fetchJson<HeroLanesFile>('pro/hero-lanes.json');

export function pickDefaultTier(tiers: Tier[]): Tier {
  return (['mythic', 'legend', 'epic', 'honor', 'glory', 'all'] as Tier[]).find((t) => tiers.includes(t)) ?? tiers[0];
}
