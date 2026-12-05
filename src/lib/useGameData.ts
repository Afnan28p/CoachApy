import { useEffect, useMemo, useState } from 'react';
import type { Hero, ProFile, ProRegion, Snapshot, Tier } from '../types';
import { loadHeroLanes, loadHeroes, loadManifest, loadProStats, loadSnapshot } from './data';
import { Model } from './engine';
import type { HeroLanesFile } from './lanes';
import { buildProfile, loadOverrides } from './lanes';
import { aggregatePro } from './pro';

export function useHeroes() {
  const [heroes, setHeroes] = useState<Hero[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadHeroes()
      .then((r) => alive && setHeroes(r.data.heroes))
      .catch((e: Error) => alive && setError(`Gagal memuat data hero: ${e.message}`));
    return () => {
      alive = false;
    };
  }, []);
  const byId = useMemo(() => new Map((heroes ?? []).map((h) => [h.id, h])), [heroes]);
  return { heroes, byId, error };
}

export interface ModelOptions {
  source: 'ranked' | 'pro';
  tier: Tier;
  region: ProRegion;
}

/** Model yang sama dengan Draft Assistant; pada sumber pro, counter dan sinergi tetap dari snapshot ranked. */
export function useModel({ source, tier, region }: ModelOptions, heroes: Hero[] | null) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [pro, setPro] = useState<ProFile | null>(null);
  const [laneFile, setLaneFile] = useState<HeroLanesFile | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    loadHeroLanes()
      .then((r) => alive && setLaneFile(r.data))
      .catch(() => alive && setLaneFile(null));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    loadManifest()
      .then((m) => {
        const list = m.data.snapshots.filter((s) => s.rank === tier);
        const entry = list.find((s) => s.days === 7) ?? list[0];
        return entry ? loadSnapshot(entry.file) : null;
      })
      .then((r) => alive && r && setSnap(r.data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [tier]);

  useEffect(() => {
    if (source !== 'pro' || pro) return;
    let alive = true;
    loadProStats()
      .then((r) => alive && setPro(r.data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [source, pro]);

  return useMemo(() => {
    if (!heroes || !snap || laneFile === undefined) return null;
    const agg = source === 'pro' && pro ? aggregatePro(pro, region, 'latest') : null;
    const useAgg = agg && Object.keys(agg.stats).length > 0;
    const lanes = laneFile ? buildProfile(heroes, laneFile, source, loadOverrides()) : undefined;
    return new Model(heroes, useAgg ? { ...snap, stats: agg.stats, source: 'pro' } : snap, lanes);
  }, [heroes, snap, pro, source, region, laneFile]);
}
