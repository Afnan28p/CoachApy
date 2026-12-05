// Lane per hero. Pemakaian nyata hanya tersedia dari MPL; Rone Arena hanya punya daftar lane resmi tanpa persentase.
import type { Hero, Lane } from '../types';
import { LANES, LANE_LABEL } from '../types';
import config from '../data/lane-config.json';

export const LANE_CONFIG = config;
export const OVERRIDE_KEY = 'ca:lanes';

export type LaneMode = 'ranked' | 'pro';
export type LaneSource = 'manual' | 'mpl' | 'rone' | 'rone+mpl';

export interface LaneUse {
  lane: Lane;
  share: number;
  /** minimal `minShare`; lane di bawahnya hanya informasi */
  valid: boolean;
  primary: boolean;
}
export interface HeroLanes {
  lanes: LaneUse[];
  source: LaneSource;
  /** jumlah pick MPL di balik angkanya */
  sample: number;
}
export type LaneProfile = Record<number, HeroLanes>;

export interface HeroLanesFile {
  generatedAt: string;
  seasons: { region: string; season: number }[];
  agreement: number | null;
  pro: Record<string, Partial<Record<Lane, number>>>;
}

export interface LaneOverride {
  lanes: Lane[];
  primary: Lane;
}
export type LaneOverrides = Record<string, LaneOverride>;

/** Perkiraan untuk lane resmi tanpa data pemakaian: urutan lane dianggap urutan keutamaan. */
const ESTIMATE: Record<number, number[]> = { 1: [1], 2: [0.65, 0.35], 3: [0.5, 0.3, 0.2], 4: [0.4, 0.3, 0.2, 0.1] };

function finish(shares: Partial<Record<Lane, number>>, source: LaneSource, sample: number, minShare: number): HeroLanes {
  const list = LANES.filter((l) => (shares[l] ?? 0) > 0)
    .map((lane) => ({ lane, share: shares[lane] ?? 0 }))
    .sort((a, b) => b.share - a.share);
  return {
    lanes: list.map((x, i) => ({ ...x, valid: i === 0 || x.share >= minShare, primary: i === 0 })),
    source,
    sample,
  };
}

function official(h: Hero): Partial<Record<Lane, number>> {
  const w = ESTIMATE[h.lanes.length] ?? h.lanes.map(() => 1 / h.lanes.length);
  return Object.fromEntries(h.lanes.map((l, i) => [l, w[i]]));
}

function fromCounts(c: Partial<Record<Lane, number>>) {
  const sample = LANES.reduce((n, l) => n + (c[l] ?? 0), 0);
  const shares: Partial<Record<Lane, number>> = {};
  for (const l of LANES) if (c[l]) shares[l] = c[l]! / sample;
  return { shares, sample };
}

function fromOverride(o: LaneOverride): HeroLanes {
  const rest = o.lanes.filter((l) => l !== o.primary);
  const shares: Partial<Record<Lane, number>> = { [o.primary]: rest.length ? 0.6 : 1 };
  for (const l of rest) shares[l] = 0.4 / rest.length;
  const h = finish(shares, 'manual', 0, 0);
  return { ...h, lanes: h.lanes.map((x) => ({ ...x, valid: true })) };
}

/**
 * Lane semua hero untuk satu mode.
 * Pro: pemakaian MPL bila sampelnya cukup, selain itu lane resmi.
 * Ranked: lane resmi ditambah lane yang valid di MPL, karena tidak ada data pemakaian per tier.
 * Override manual selalu menang.
 */
export function buildProfile(heroes: Hero[], file: HeroLanesFile, mode: LaneMode, overrides: LaneOverrides = {}, cfg = LANE_CONFIG): LaneProfile {
  const out: LaneProfile = {};
  for (const h of heroes) {
    const o = overrides[h.id];
    if (o?.lanes.length) {
      out[h.id] = fromOverride(o);
      continue;
    }
    const { shares, sample } = fromCounts(file.pro[h.id] ?? {});
    if (sample < cfg.minSample) {
      out[h.id] = finish(official(h), 'rone', sample, cfg.minShare);
    } else if (mode === 'pro') {
      out[h.id] = finish(shares, 'mpl', sample, cfg.minShare);
    } else {
      const merged = { ...shares };
      for (const l of h.lanes) merged[l] = Math.max(merged[l] ?? 0, cfg.minShare);
      out[h.id] = finish(merged, 'rone+mpl', sample, cfg.minShare);
    }
  }
  return out;
}

export const validLanes = (h?: HeroLanes) => (h ? h.lanes.filter((l) => l.valid) : []);

/** Peluang main di tiap lane untuk mesin draft: hanya lane valid, dinormalkan. */
export function laneProbs(h: HeroLanes): Partial<Record<Lane, number>> {
  const v = validLanes(h);
  const sum = v.reduce((t, l) => t + l.share, 0) || 1;
  return Object.fromEntries(v.map((l) => [l.lane, l.share / sum]));
}

export const flexLabel = (h?: HeroLanes) => validLanes(h).map((l) => LANE_LABEL[l.lane]).join(' atau ');

export const SOURCE_LABEL: Record<LaneSource, string> = {
  manual: 'manual',
  mpl: 'data MPL',
  rone: 'lane resmi, persentase perkiraan',
  'rone+mpl': 'resmi + MPL',
};

export function loadOverrides(): LaneOverrides {
  try {
    return JSON.parse(localStorage.getItem(OVERRIDE_KEY) ?? '{}') as LaneOverrides;
  } catch {
    return {};
  }
}
export function saveOverrides(o: LaneOverrides) {
  try {
    localStorage.setItem(OVERRIDE_KEY, JSON.stringify(o));
  } catch {
    /* penyimpanan penuh */
  }
}
