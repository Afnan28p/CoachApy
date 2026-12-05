export type Side = 'blue' | 'red';
export type StepType = 'ban' | 'pick';
export type Lane = 'exp' | 'mid' | 'roam' | 'jungle' | 'gold';
export type Role = 'tank' | 'fighter' | 'assassin' | 'mage' | 'marksman' | 'support';
export type Tier = 'all' | 'epic' | 'legend' | 'mythic' | 'honor' | 'glory';

export const LANES: Lane[] = ['exp', 'mid', 'gold', 'jungle', 'roam'];
export const LANE_LABEL: Record<Lane, string> = {
  exp: 'EXP',
  mid: 'Mid',
  gold: 'Gold',
  jungle: 'Jungle',
  roam: 'Roam',
};
export const ROLES: Role[] = ['tank', 'fighter', 'assassin', 'mage', 'marksman', 'support'];
export const ROLE_LABEL: Record<Role, string> = {
  tank: 'Tank',
  fighter: 'Fighter',
  assassin: 'Assassin',
  mage: 'Mage',
  marksman: 'Marksman',
  support: 'Support',
};
export const TIERS: { id: Tier; label: string }[] = [
  { id: 'epic', label: 'Epic' },
  { id: 'legend', label: 'Legend' },
  { id: 'mythic', label: 'Mythic' },
  { id: 'honor', label: 'Mythic Honor' },
  { id: 'glory', label: 'Mythic Glory+ / Immortal' },
  { id: 'all', label: 'Semua tier' },
];
export const SIDE_LABEL: Record<Side, string> = { blue: 'Biru', red: 'Merah' };
export const other = (s: Side): Side => (s === 'blue' ? 'red' : 'blue');

export interface Hero {
  id: number;
  name: string;
  head: string;
  roles: Role[];
  lanes: Lane[];
  assist: number[];
  strong: number[];
  weak: number[];
}

export interface HeroesFile {
  patch: string;
  generatedAt: string;
  heroes: Hero[];
}

/** Matriks sparse: m[a][b] = nilai (poin win rate, 0.04 = +4%). */
export type SparseMatrix = Record<string, Record<string, number>>;

export interface Snapshot {
  rank: Tier;
  days: number;
  patch: string;
  generatedAt: string;
  /** id -> [pick rate, ban rate, win rate] */
  stats: Record<string, [number, number, number]>;
  /** counter[a][b] = keunggulan a terhadap b */
  counter: SparseMatrix;
  synergy: SparseMatrix;
  /** sumber statistik snapshot ranked: 'rone' (utama) atau 'mlbbhub' (cadangan) */
  source?: 'rone' | 'mlbbhub' | 'pro';
  synergySource?: 'rone' | 'carried' | 'none';
}

export type StatSource = 'ranked' | 'pro';
export type ProRegion = 'all' | 'ID' | 'PH' | 'MY';
export type ProSeason = 'latest' | 'all' | number;

/** Agregat satu region-season dari job MPL (public/data/pro/pro-stats.json). h[id] = [pick, ban, menang]. */
export interface ProEntry {
  region: 'ID' | 'PH' | 'MY';
  season: number;
  games: number;
  gamesWithBans: number;
  lastDate: string | null;
  h: Record<string, [number, number, number]>;
}
export interface ProFile {
  generatedAt: string;
  attribution: string;
  license: string;
  draftStepGames: number;
  entries: ProEntry[];
  pages: { title: string; region: string; season: number; stage: string }[];
}

export interface ManifestEntry {
  rank: Tier;
  days: number;
  file: string;
  generatedAt: string;
  source?: 'rone' | 'mlbbhub';
  synergySource?: 'rone' | 'carried' | 'none';
}
export interface Manifest {
  patch?: string;
  generatedAt?: string;
  snapshots: ManifestEntry[];
}

export interface DraftStep {
  type: StepType;
  side: Side;
}
export interface DraftTemplate {
  id: string;
  name: string;
  verified: boolean;
  note: string;
  steps: DraftStep[];
}

export interface Reason {
  text: string;
  /** bobot kontribusi (untuk pengurutan alasan) */
  weight: number;
}
export interface Scored {
  heroId: number;
  /** skor mentah */
  score: number;
  /** probabilitas (prediksi) atau skor 0-100 (rekomendasi) */
  value: number;
  reasons: string[];
  lane?: Lane;
  /** prediksi lawan: hero meta lepas yang cocok lane kosong lawan ("Kemungkinan snap pick") */
  snap?: boolean;
  /** rekomendasi: ambil agar tidak jatuh ke lawan ("DENY PICK") */
  deny?: boolean;
  /** rekomendasi: hero ini adalah Priority Pick */
  priority?: boolean;
}
