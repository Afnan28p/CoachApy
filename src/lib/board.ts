// Model papan simulasi: fungsi murni, tanpa React.
// Koordinat memakai kanvas 2000 x 1334, mengikuti rasio foto peta (1024 x 683). Biru di kiri bawah, Merah di kanan atas.

export const MAP_W = 2000;
export const MAP_H = 1334;
/** Versi 1: kanvas persegi. Versi 2: foto pertama. Versi 3: foto sekarang. */
export const MAP_VERSION = 3;
export const MAX_HEROES_PER_TEAM = 5;

export type TokenTeam = 'blue' | 'red' | 'neutral';
export type TokenKind = 'hero' | 'minion' | 'objective';

export interface Point {
  x: number;
  y: number;
}

export interface Token {
  id: string;
  kind: TokenKind;
  team: TokenTeam;
  heroId?: number;
  label: string;
}

interface DrawingBase {
  id: string;
  color: string;
}
export type Drawing =
  | (DrawingBase & { type: 'pen'; points: Point[] })
  | (DrawingBase & { type: 'arrow'; from: Point; to: Point })
  | (DrawingBase & { type: 'circle'; center: Point; radius: number })
  | (DrawingBase & { type: 'text'; at: Point; text: string });

export interface Frame {
  id: string;
  /** penanda menit permainan, mis. "1:45" */
  time: string;
  note: string;
  positions: Record<string, Point>;
  drawings: Drawing[];
}

export interface Board {
  id: string;
  title: string;
  tokens: Token[];
  frames: Frame[];
  updatedAt: number;
  mapVersion?: number;
}

let counter = 0;
export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `id-${Date.now()}-${++counter}`;

const clampPoint = (p: Point): Point => ({
  x: Math.max(0, Math.min(MAP_W, p.x)),
  y: Math.max(0, Math.min(MAP_H, p.y)),
});

const newFrame = (positions: Record<string, Point> = {}, time = '0:00'): Frame => ({
  id: uid(),
  time,
  note: '',
  positions,
  drawings: [],
});

export function newBoard(title: string): Board {
  return { id: uid(), title, tokens: [], frames: [newFrame()], updatedAt: Date.now(), mapVersion: MAP_VERSION };
}

/** Titik awal token: menyebar di sekitar base tim agar tidak bertumpuk. */
export function spawnPoint(team: TokenTeam, index: number): Point {
  if (team === 'neutral') return { x: 850 + (index % 4) * 100, y: 600 + Math.floor(index / 4) * 100 };
  const base = team === 'blue' ? { x: 260, y: 960 } : { x: 1600, y: 250 };
  const dir = team === 'blue' ? 1 : -1;
  return { x: base.x + dir * (index % 3) * 130, y: base.y - dir * Math.floor(index / 3) * 120 };
}

/** Alasan token hero tidak bisa ditambahkan, atau null bila boleh. */
export function heroBlockReason(board: Board, team: TokenTeam, heroId: number): string | null {
  if (board.tokens.some((t) => t.kind === 'hero' && t.heroId === heroId)) return 'Hero ini sudah ada di papan.';
  if (board.tokens.filter((t) => t.kind === 'hero' && t.team === team).length >= MAX_HEROES_PER_TEAM) {
    return 'Tim ini sudah punya 5 hero.';
  }
  return null;
}

/** Token baru muncul di semua frame pada posisi yang sama. */
export function addToken(board: Board, token: Omit<Token, 'id'>, at?: Point): Board {
  const t: Token = { ...token, id: uid() };
  const sameTeam = board.tokens.filter((x) => x.team === token.team).length;
  const pos = clampPoint(at ?? spawnPoint(token.team, sameTeam));
  return {
    ...board,
    tokens: [...board.tokens, t],
    frames: board.frames.map((f) => ({ ...f, positions: { ...f.positions, [t.id]: pos } })),
  };
}

export function removeToken(board: Board, tokenId: string): Board {
  return {
    ...board,
    tokens: board.tokens.filter((t) => t.id !== tokenId),
    frames: board.frames.map((f) => {
      const positions = { ...f.positions };
      delete positions[tokenId];
      return { ...f, positions };
    }),
  };
}

const mapFrame = (board: Board, index: number, fn: (f: Frame) => Frame): Board => ({
  ...board,
  frames: board.frames.map((f, i) => (i === index ? fn(f) : f)),
});

export const moveToken = (board: Board, index: number, tokenId: string, to: Point): Board =>
  mapFrame(board, index, (f) => ({ ...f, positions: { ...f.positions, [tokenId]: clampPoint(to) } }));

export const addDrawing = (board: Board, index: number, d: Drawing): Board =>
  mapFrame(board, index, (f) => ({ ...f, drawings: [...f.drawings, d] }));

export const removeDrawing = (board: Board, index: number, id: string): Board =>
  mapFrame(board, index, (f) => ({ ...f, drawings: f.drawings.filter((d) => d.id !== id) }));

export const updateFrame = (board: Board, index: number, patch: Partial<Pick<Frame, 'time' | 'note'>>): Board =>
  mapFrame(board, index, (f) => ({ ...f, ...patch }));

/** Frame baru menyalin posisi token dan waktu; coretan tidak ikut karena milik satu langkah. */
export function insertFrameAfter(board: Board, index: number): Board {
  const src = board.frames[index];
  const frames = [...board.frames];
  frames.splice(index + 1, 0, newFrame({ ...src.positions }, src.time));
  return { ...board, frames };
}

export function removeFrame(board: Board, index: number): Board {
  if (board.frames.length <= 1) return board;
  return { ...board, frames: board.frames.filter((_, i) => i !== index) };
}

export function moveFrame(board: Board, index: number, delta: -1 | 1): Board {
  const to = index + delta;
  if (to < 0 || to >= board.frames.length) return board;
  const frames = [...board.frames];
  [frames[index], frames[to]] = [frames[to], frames[index]];
  return { ...board, frames };
}

/**
 * Homografi dari kanvas lama ke kanvas foto sekarang, dihitung dari sudut lapangan yang sama pada tiap gambar.
 * Versi 1 = kanvas persegi, versi 2 = foto pertama (2000 x 900).
 */
const FROM_V1 = [1.615209365, -0.1993720712, 218.75, -0.004061772305, 0.7615041566, 171.8770132, 2.286186832e-05, -0.0001732083712];
const FROM_V2 = [2.019330121, 0.8797198712, -1173.039066, -0.0115954873, 2.287618267, 3.448929383, -9.099540473e-06, 0.0008238958365];

function warp(m: number[], p: Point): Point {
  const [a, b, c, d, e, f, g, h] = m;
  const w = g * p.x + h * p.y + 1;
  return clampPoint({ x: Math.round((a * p.x + b * p.y + c) / w), y: Math.round((d * p.x + e * p.y + f) / w) });
}
export const oldToPhoto = (p: Point) => warp(FROM_V1, p);
export const prevPhotoToPhoto = (p: Point) => warp(FROM_V2, p);

/** Papan lama dipindahkan ke kanvas foto, jadi token dan coretan tetap di titik peta yang sama. */
export function migrateBoard<T>(input: T): T {
  const b = input as unknown as Board;
  if (!b || b.mapVersion === MAP_VERSION || !Array.isArray(b.frames)) return input;
  const move = b.mapVersion === 2 ? prevPhotoToPhoto : oldToPhoto;
  const frames = b.frames.map((f) => {
    if (!f?.positions || !Array.isArray(f.drawings)) return f;
    const positions = Object.fromEntries(Object.entries(f.positions).map(([k, v]) => [k, move(v)]));
    const drawings = f.drawings.map((d): Drawing => {
      if (d.type === 'pen') return { ...d, points: d.points.map(move) };
      if (d.type === 'arrow') return { ...d, from: move(d.from), to: move(d.to) };
      if (d.type === 'text') return { ...d, at: move(d.at) };
      const center = move(d.center);
      const edge = move({ x: d.center.x + d.radius, y: d.center.y });
      return { ...d, center, radius: Math.round(Math.hypot(edge.x - center.x, edge.y - center.y)) };
    });
    return { ...f, positions, drawings };
  });
  return { ...b, frames, mapVersion: MAP_VERSION } as unknown as T;
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Posisi token saat berpindah dari frame a ke b; t = 0..1. */
export function interpolate(a: Frame, b: Frame, t: number): Record<string, Point> {
  const k = ease(Math.max(0, Math.min(1, t)));
  const out: Record<string, Point> = {};
  for (const [id, pa] of Object.entries(a.positions)) {
    const pb = b.positions[id] ?? pa;
    out[id] = { x: pa.x + (pb.x - pa.x) * k, y: pa.y + (pb.y - pa.y) * k };
  }
  return out;
}

/* ------------------------------ Undo / redo ------------------------------ */

export const HISTORY_LIMIT = 100;

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}
export const historyOf = <T,>(present: T): History<T> => ({ past: [], present, future: [] });
export const commit = <T,>(h: History<T>, next: T): History<T> =>
  next === h.present ? h : { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
export const undo = <T,>(h: History<T>): History<T> =>
  h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] } : h;
export const redo = <T,>(h: History<T>): History<T> =>
  h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h;

/* ------------------------------ Validasi ------------------------------ */

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPoint = (p: unknown): p is Point => !!p && isNum((p as Point).x) && isNum((p as Point).y);
const isStr = (v: unknown, max = 500): v is string => typeof v === 'string' && v.length <= max;

function validDrawing(d: unknown): boolean {
  const x = d as Drawing;
  if (!x || !isStr(x.id, 64) || !isStr(x.color, 32)) return false;
  switch (x.type) {
    case 'pen':
      return Array.isArray(x.points) && x.points.length <= 5000 && x.points.every(isPoint);
    case 'arrow':
      return isPoint(x.from) && isPoint(x.to);
    case 'circle':
      return isPoint(x.center) && isNum(x.radius);
    case 'text':
      return isPoint(x.at) && isStr(x.text, 200);
    default:
      return false;
  }
}

/** Papan dari file atau link bisa dari siapa saja: periksa bentuknya sebelum dipakai. */
export function isValidBoard(b: unknown): b is Board {
  const x = b as Board;
  if (!x || !isStr(x.id, 64) || !isStr(x.title, 200)) return false;
  if (!Array.isArray(x.tokens) || x.tokens.length > 60 || !Array.isArray(x.frames) || !x.frames.length || x.frames.length > 200) return false;
  const tokensOk = x.tokens.every(
    (t) =>
      t &&
      isStr(t.id, 64) &&
      isStr(t.label, 60) &&
      ['hero', 'minion', 'objective'].includes(t.kind) &&
      ['blue', 'red', 'neutral'].includes(t.team) &&
      (t.heroId === undefined || isNum(t.heroId)),
  );
  return (
    tokensOk &&
    x.frames.every(
      (f) =>
        f &&
        isStr(f.id, 64) &&
        isStr(f.time, 20) &&
        isStr(f.note, 1000) &&
        !!f.positions &&
        Object.values(f.positions).every(isPoint) &&
        Array.isArray(f.drawings) &&
        f.drawings.every(validDrawing),
    )
  );
}
