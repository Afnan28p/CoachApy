// Workspace tim. Tersimpan di browser (tanpa akun); peran hanya label sampai ada backend.
import { useSyncExternalStore } from 'react';
import type { Board } from './board';
import { isValidBoard, migrateBoard, newBoard, uid } from './board';

export const WORKSPACE_KEY = 'ca:workspace';

export type MemberRole = 'head-coach' | 'analyst' | 'assistant-coach' | 'manager' | 'player';
export const MEMBER_ROLES: { id: MemberRole; label: string }[] = [
  { id: 'head-coach', label: 'Head coach' },
  { id: 'analyst', label: 'Analyst' },
  { id: 'assistant-coach', label: 'Assistant coach' },
  { id: 'manager', label: 'Manager' },
  { id: 'player', label: 'Pemain' },
];

export type Comfort = 1 | 2 | 3;
export const COMFORT_LABEL: Record<Comfort, string> = { 1: 'Masih belajar', 2: 'Nyaman', 3: 'Andalan' };

export interface PoolHero {
  hero: number;
  comfort: Comfort;
}

export interface Member {
  id: string;
  name: string;
  role: MemberRole;
  pool: PoolHero[];
}

export type PlayCategory = 'komposisi' | 'early' | 'rotasi' | 'lainnya';
export const PLAY_CATEGORIES: { id: PlayCategory; label: string }[] = [
  { id: 'komposisi', label: 'Komposisi' },
  { id: 'early', label: 'Rencana early game' },
  { id: 'rotasi', label: 'Rotasi' },
  { id: 'lainnya', label: 'Lainnya' },
];

export interface PlayEntry {
  id: string;
  title: string;
  category: PlayCategory;
  heroes: number[];
  text: string;
  boardIds: string[];
  planIds: string[];
  updatedAt: number;
}

export interface VodMark {
  id: string;
  time: string;
  label: string;
}

export interface PlayerLine {
  hero?: number;
  k: number;
  d: number;
  a: number;
}

export type EventType = 'scrim' | 'review' | 'turnamen' | 'latihan';
export const EVENT_TYPES: { id: EventType; label: string }[] = [
  { id: 'scrim', label: 'Scrim' },
  { id: 'review', label: 'Review' },
  { id: 'latihan', label: 'Latihan' },
  { id: 'turnamen', label: 'Turnamen' },
];

export interface TeamEvent {
  id: string;
  title: string;
  type: EventType;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM; kosong = sepanjang hari */
  time: string;
  durationMin: number;
  notes: string;
}

export interface ScrimNote {
  id: string;
  date: string;
  opponent: string;
  result: 'win' | 'loss' | 'draw';
  score: string;
  ourPicks: number[];
  enemyPicks: number[];
  notes: string;
  playerNotes: Record<string, string>;
  playerStats: Record<string, PlayerLine>;
  vod: string;
  marks: VodMark[];
  updatedAt: number;
}

export interface CounterPlan {
  /** hero lawan yang diantisipasi */
  enemy: number;
  answers: number[];
}

export interface DraftPlan {
  id: string;
  opponent: string;
  side: 'blue' | 'red' | 'any';
  banTargets: number[];
  firstPicks: number[];
  counters: CounterPlan[];
  notes: string;
  boardIds: string[];
  updatedAt: number;
}

export interface TeamSpace {
  id: string;
  name: string;
  members: Member[];
  boards: Board[];
  plans: DraftPlan[];
  playbook: PlayEntry[];
  scrims: ScrimNote[];
  events: TeamEvent[];
  createdAt: number;
}

export interface WorkspaceState {
  activeTeamId: string | null;
  teams: TeamSpace[];
}

export const emptyState = (): WorkspaceState => ({ activeTeamId: null, teams: [] });

export const newPlan = (opponent: string): DraftPlan => ({
  id: uid(),
  opponent,
  side: 'any',
  banTargets: [],
  firstPicks: [],
  counters: [],
  notes: '',
  boardIds: [],
  updatedAt: Date.now(),
});

/* ------------------------------ Operasi murni ------------------------------ */

export function addTeam(s: WorkspaceState, name: string): WorkspaceState {
  const team: TeamSpace = { id: uid(), name, members: [], boards: [], plans: [], playbook: [], scrims: [], events: [], createdAt: Date.now() };
  return { activeTeamId: team.id, teams: [...s.teams, team] };
}

export function removeTeam(s: WorkspaceState, id: string): WorkspaceState {
  const teams = s.teams.filter((t) => t.id !== id);
  return { teams, activeTeamId: s.activeTeamId === id ? (teams[0]?.id ?? null) : s.activeTeamId };
}

export const patchTeam = (s: WorkspaceState, id: string, fn: (t: TeamSpace) => TeamSpace): WorkspaceState => ({
  ...s,
  teams: s.teams.map((t) => (t.id === id ? fn(t) : t)),
});

export const activeTeam = (s: WorkspaceState): TeamSpace | null =>
  s.teams.find((t) => t.id === s.activeTeamId) ?? s.teams[0] ?? null;

export const addMember = (t: TeamSpace, name: string, role: MemberRole): TeamSpace => ({
  ...t,
  members: [...t.members, { id: uid(), name, role, pool: [] }],
});
/** Catatan scrim untuk pemain yang dihapus ikut dibersihkan. */
export const removeMember = (t: TeamSpace, id: string): TeamSpace => ({
  ...t,
  members: t.members.filter((m) => m.id !== id),
  scrims: t.scrims.map((s) => {
    const playerNotes = { ...s.playerNotes };
    const playerStats = { ...s.playerStats };
    delete playerNotes[id];
    delete playerStats[id];
    return { ...s, playerNotes, playerStats };
  }),
});

export const setPool = (t: TeamSpace, memberId: string, pool: PoolHero[]): TeamSpace => ({
  ...t,
  members: t.members.map((m) => (m.id === memberId ? { ...m, pool } : m)),
});

/** Semua hero di pool anggota tim; dipakai sebagai hero pool Draft Assistant. */
export const teamPoolIds = (t: TeamSpace): number[] => [...new Set(t.members.flatMap((m) => m.pool.map((p) => p.hero)))];

export const newPlay = (title: string): PlayEntry => ({
  id: uid(),
  title,
  category: 'komposisi',
  heroes: [],
  text: '',
  boardIds: [],
  planIds: [],
  updatedAt: Date.now(),
});

export const upsertPlay = (t: TeamSpace, p: PlayEntry): TeamSpace => {
  const next = { ...p, updatedAt: Date.now() };
  return t.playbook.some((x) => x.id === p.id)
    ? { ...t, playbook: t.playbook.map((x) => (x.id === p.id ? next : x)) }
    : { ...t, playbook: [...t.playbook, next] };
};
export const removePlay = (t: TeamSpace, id: string): TeamSpace => ({ ...t, playbook: t.playbook.filter((p) => p.id !== id) });

export const newScrim = (opponent: string, date: string): ScrimNote => ({
  id: uid(),
  date,
  opponent,
  result: 'win',
  score: '',
  ourPicks: [],
  enemyPicks: [],
  notes: '',
  playerNotes: {},
  playerStats: {},
  vod: '',
  marks: [],
  updatedAt: Date.now(),
});

export const upsertScrim = (t: TeamSpace, s: ScrimNote): TeamSpace => {
  const next = { ...s, updatedAt: Date.now() };
  return t.scrims.some((x) => x.id === s.id)
    ? { ...t, scrims: t.scrims.map((x) => (x.id === s.id ? next : x)) }
    : { ...t, scrims: [...t.scrims, next] };
};
export const removeScrim = (t: TeamSpace, id: string): TeamSpace => ({ ...t, scrims: t.scrims.filter((s) => s.id !== id) });

/** Tanggal lokal: toISOString memakai UTC, jadi pagi hari WIB akan terbaca hari sebelumnya. */
export function localDate(d = new Date()): string {
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Sel kalender satu bulan, minggu mulai Senin; null = sel kosong. */
export function calendarCells(year: number, month: number): (string | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(localDate(new Date(year, month, d)));
  return cells;
}

export const newEvent = (title: string, date: string, time: string, type: EventType): TeamEvent => ({
  id: uid(),
  title,
  type,
  date,
  time,
  durationMin: 120,
  notes: '',
});
export const upsertEvent = (t: TeamSpace, e: TeamEvent): TeamSpace =>
  t.events.some((x) => x.id === e.id) ? { ...t, events: t.events.map((x) => (x.id === e.id ? e : x)) } : { ...t, events: [...t.events, e] };
export const removeEvent = (t: TeamSpace, id: string): TeamSpace => ({ ...t, events: t.events.filter((e) => e.id !== id) });

/** Hanya http(s): nilai ini dipakai sebagai href dan bisa datang dari berkas impor. */
export function safeUrl(v: string): string | null {
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

/** "12:34" atau "1:02:03" -> detik; null bila bukan penanda waktu. */
export function parseTime(v: string): number | null {
  const m = v.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

/** Link VOD pada detik tertentu. Hanya YouTube yang punya parameter waktu baku; lainnya tetap ke awal video. */
export function vodAt(vod: string, time: string): string | null {
  const url = safeUrl(vod);
  if (!url) return null;
  const sec = parseTime(time);
  const u = new URL(url);
  if (sec !== null && /(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname)) u.searchParams.set('t', `${sec}s`);
  return u.href;
}

export const upsertBoard = (t: TeamSpace, b: Board): TeamSpace => {
  const next = { ...b, updatedAt: Date.now() };
  return t.boards.some((x) => x.id === b.id)
    ? { ...t, boards: t.boards.map((x) => (x.id === b.id ? next : x)) }
    : { ...t, boards: [...t.boards, next] };
};

/** Papan yang dihapus juga dilepas dari semua draft plan. */
export const removeBoard = (t: TeamSpace, id: string): TeamSpace => ({
  ...t,
  boards: t.boards.filter((b) => b.id !== id),
  plans: t.plans.map((p) => ({ ...p, boardIds: p.boardIds.filter((x) => x !== id) })),
});

export const upsertPlan = (t: TeamSpace, p: DraftPlan): TeamSpace => {
  const next = { ...p, updatedAt: Date.now() };
  return t.plans.some((x) => x.id === p.id)
    ? { ...t, plans: t.plans.map((x) => (x.id === p.id ? next : x)) }
    : { ...t, plans: [...t.plans, next] };
};
export const removePlan = (t: TeamSpace, id: string): TeamSpace => ({ ...t, plans: t.plans.filter((p) => p.id !== id) });

export const createBoardIn = (t: TeamSpace, title: string): { team: TeamSpace; board: Board } => {
  const board = newBoard(title);
  return { team: upsertBoard(t, board), board };
};

/* ------------------------------ Validasi & berkas ------------------------------ */

const ids = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'number');

export function isValidPlan(p: unknown): p is DraftPlan {
  const x = p as DraftPlan;
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.opponent === 'string' &&
    x.opponent.length <= 200 &&
    ['blue', 'red', 'any'].includes(x.side) &&
    ids(x.banTargets) &&
    ids(x.firstPicks) &&
    Array.isArray(x.counters) &&
    x.counters.every((c) => typeof c?.enemy === 'number' && ids(c.answers)) &&
    typeof x.notes === 'string' &&
    x.notes.length <= 5000 &&
    Array.isArray(x.boardIds)
  );
}

export function isValidPlay(p: unknown): p is PlayEntry {
  const x = p as PlayEntry;
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.title === 'string' &&
    x.title.length <= 200 &&
    PLAY_CATEGORIES.some((c) => c.id === x.category) &&
    ids(x.heroes) &&
    typeof x.text === 'string' &&
    x.text.length <= 10000 &&
    Array.isArray(x.boardIds) &&
    Array.isArray(x.planIds)
  );
}

function isValidScrim(s: unknown): s is ScrimNote {
  const x = s as ScrimNote;
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.date === 'string' &&
    typeof x.opponent === 'string' &&
    ['win', 'loss', 'draw'].includes(x.result) &&
    ids(x.ourPicks) &&
    ids(x.enemyPicks) &&
    typeof x.notes === 'string' &&
    !!x.playerNotes &&
    Object.values(x.playerNotes).every((v) => typeof v === 'string') &&
    !!x.playerStats &&
    Object.values(x.playerStats).every((l) => [l?.k, l?.d, l?.a].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) &&
    typeof x.vod === 'string' &&
    Array.isArray(x.marks) &&
    x.marks.every((m) => typeof m?.time === 'string' && typeof m?.label === 'string')
  );
}

function isValidEvent(e: unknown): e is TeamEvent {
  const x = e as TeamEvent;
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.title === 'string' &&
    EVENT_TYPES.some((t) => t.id === x.type) &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.date) &&
    /^(\d{2}:\d{2})?$/.test(x.time) &&
    typeof x.durationMin === 'number' &&
    typeof x.notes === 'string'
  );
}

/** Tim yang disimpan versi lama belum punya pool, playbook, catatan scrim, statistik, dan jadwal. */
export function upgradeTeam(t: unknown): unknown {
  const x = t as Partial<TeamSpace> | null;
  if (!x || typeof x !== 'object') return t;
  return {
    ...x,
    members: Array.isArray(x.members) ? x.members.map((m) => ({ ...m, pool: m?.pool ?? [] })) : x.members,
    boards: Array.isArray(x.boards) ? x.boards.map(migrateBoard) : x.boards,
    playbook: x.playbook ?? [],
    scrims: Array.isArray(x.scrims) ? x.scrims.map((s) => ({ ...s, playerStats: s?.playerStats ?? {} })) : [],
    events: x.events ?? [],
  };
}

export function isValidTeam(t: unknown): t is TeamSpace {
  const x = t as TeamSpace;
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    Array.isArray(x.members) &&
    x.members.every(
      (m) =>
        typeof m?.name === 'string' &&
        MEMBER_ROLES.some((r) => r.id === m.role) &&
        Array.isArray(m.pool) &&
        m.pool.every((p) => typeof p?.hero === 'number' && [1, 2, 3].includes(p.comfort)),
    ) &&
    Array.isArray(x.boards) &&
    x.boards.every(isValidBoard) &&
    Array.isArray(x.plans) &&
    x.plans.every(isValidPlan) &&
    Array.isArray(x.playbook) &&
    x.playbook.every(isValidPlay) &&
    Array.isArray(x.scrims) &&
    x.scrims.every(isValidScrim) &&
    Array.isArray(x.events) &&
    x.events.every(isValidEvent)
  );
}

export const exportTeam = (t: TeamSpace) => JSON.stringify({ format: 'coach-apy-team', version: 1, team: t }, null, 2);

/** Berkas impor selalu menjadi tim baru, jadi tidak pernah menimpa data yang ada. */
export function importTeam(s: WorkspaceState, text: string): WorkspaceState {
  let parsed: { format?: string; team?: unknown };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Berkas bukan JSON yang valid.');
  }
  const incoming = upgradeTeam(parsed.team);
  if (parsed.format !== 'coach-apy-team' || !isValidTeam(incoming)) throw new Error('Berkas bukan cadangan tim Coach Apy.');
  const team: TeamSpace = { ...incoming, id: uid() };
  return { activeTeamId: team.id, teams: [...s.teams, team] };
}

/* ------------------------------ Penyimpanan ------------------------------ */

function read(): WorkspaceState {
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as WorkspaceState;
    return Array.isArray(parsed.teams) ? { activeTeamId: parsed.activeTeamId ?? null, teams: parsed.teams.map(upgradeTeam).filter(isValidTeam) } : emptyState();
  } catch {
    return emptyState();
  }
}

let state: WorkspaceState | null = null;
let saveFailed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const current = () => (state ??= read());

/** Mengubah state dan menyimpannya. Berbeda dari cache data, kegagalan simpan di sini harus terlihat oleh pengguna. */
export function updateWorkspace(fn: (s: WorkspaceState) => WorkspaceState) {
  state = fn(current());
  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(state));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === WORKSPACE_KEY) {
      state = read();
      emit();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

export const useWorkspace = () => useSyncExternalStore(subscribe, current);
export const useSaveFailed = () => useSyncExternalStore(subscribe, () => saveFailed);
