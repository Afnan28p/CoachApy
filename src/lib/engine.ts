import type { Hero, Lane, Scored, Snapshot } from '../types';
import type { LaneProfile } from './lanes';
import { LANE_CONFIG, flexLabel, laneProbs, validLanes } from './lanes';
import { LANES, LANE_LABEL } from '../types';

/* ------------------------------------------------------------------ */
/* Konstanta & bobot (nilai awal manual, lihat PRD "Metrik sukses")    */
/* ------------------------------------------------------------------ */

/** Poin win rate yang dianggap "1.0" pada skala ternormalisasi (4%). */
const EFFECT_SCALE = 0.04;
const NORM_CLAMP = 2;
/** Nilai cadangan dari relasi kurasi (/relations) saat statistik kosong. */
const RELATION_FALLBACK = 0.015;
/** Bobot hero yang tidak bisa ditempatkan ke lane mana pun dalam sebuah penugasan. */
const UNASSIGNED_WEIGHT = 0.05;

/** Bobot prediksi lawan per nomor pick lawan (1..5): w1 meta, w2 role, w3 sinergi, w4 counter, T suhu softmax. */
export const ENEMY_WEIGHTS = [
  { w1: 4.0, w2: 0.5, w3: 0.0, w4: 0.5, w5: 2.0, T: 0.75 },
  { w1: 3.0, w2: 1.5, w3: 0.8, w4: 1.0, w5: 2.0, T: 0.75 },
  { w1: 2.2, w2: 2.5, w3: 1.2, w4: 1.4, w5: 1.8, T: 0.7 },
  { w1: 1.5, w2: 4.0, w3: 1.5, w4: 1.8, w5: 1.2, T: 0.6 },
  { w1: 1.0, w2: 5.0, w3: 1.5, w4: 2.5, w5: 1.0, T: 0.55 },
];

/** Bobot rekomendasi per nomor pick kita (1..5): a1 counter terkunci, a2 counter prediksi, a3 sinergi, a4 meta, a5 risiko, a6 Priority Pick. */
export const OWN_WEIGHTS = [
  { a1: 0.8, a2: 1.2, a3: 0.0, a4: 3.0, a5: 1.5, a6: 2.5 },
  { a1: 1.2, a2: 1.2, a3: 0.8, a4: 2.4, a5: 1.3, a6: 2.5 },
  { a1: 1.8, a2: 1.0, a3: 1.2, a4: 1.8, a5: 1.0, a6: 2.5 },
  { a1: 2.5, a2: 0.8, a3: 1.4, a4: 1.2, a5: 0.6, a6: 1.0 },
  { a1: 3.5, a2: 0.5, a3: 1.4, a4: 0.8, a5: 0.0, a6: 0.5 },
];

/* Priority Pick: ambang hero meta (bisa dikalibrasi per tier dari log draft). */
export const CONTEST_THRESHOLD = 0.4;
export const TOP_BAN_COUNT = 10;
/** Counter terburuk terhadap satu hero lawan terkunci di bawah ini => peringatan, bukan banner. */
export const PRIORITY_COUNTER_LIMIT = -0.03;
/** Peluang lane kosong minimum agar hero dianggap "mengisi lane kosong". */
const OPEN_LANE_THRESHOLD = 0.5;
/** Penalti jika hero tidak mengisi lane kosong tim sendiri (mode "semua lane"). */
const OWN_ROLE_PENALTY = 3;

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const norm = (raw: number) => clamp(raw / EFFECT_SCALE, -NORM_CLAMP, NORM_CLAMP);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const std = (xs: number[], m: number) =>
  Math.sqrt(mean(xs.map((x) => (x - m) * (x - m)))) || 1;

export const fmtPct = (x: number, digits = 1) =>
  (x * 100).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: digits });
const signedPct = (x: number) => `${x >= 0 ? '+' : '−'}${fmtPct(Math.abs(x))}%`;

/* ------------------------------------------------------------------ */
/* Model data                                                          */
/* ------------------------------------------------------------------ */

export class Model {
  readonly byId = new Map<number, Hero>();
  private readonly metaMap = new Map<number, number>();

  constructor(
    readonly heroes: Hero[],
    readonly snap: Snapshot,
    /** lane dari data; tanpa ini mesin memakai lane resmi dengan perkiraan */
    readonly lanes?: LaneProfile,
  ) {
    heroes.forEach((h) => this.byId.set(h.id, h));
    const entries = heroes.map((h) => ({ id: h.id, s: snap.stats[h.id] }));
    const maxPick = Math.max(...entries.map((e) => e.s?.[0] ?? 0), 1e-9);
    const maxBan = Math.max(...entries.map((e) => e.s?.[1] ?? 0), 1e-9);
    for (const { id, s } of entries) {
      const [pick, ban, win] = s ?? [0, 0, 0.5];
      const winN = clamp((win - 0.46) / (0.58 - 0.46), 0, 1);
      this.metaMap.set(id, 0.4 * (pick / maxPick) + 0.4 * (ban / maxBan) + 0.2 * winN);
    }

    // Hero meta: Contest Rate (pick + ban) >= 40% ATAU top 10 ban rate.
    const withStats = entries.filter((e) => e.s);
    const topBan = [...withStats].sort((a, b) => b.s![1] - a.s![1]).slice(0, TOP_BAN_COUNT);
    for (const e of withStats) if (e.s![0] + e.s![1] >= CONTEST_THRESHOLD) this.metaIds.add(e.id);
    for (const e of topBan) this.metaIds.add(e.id);
    // PriorityScore = Contest x (Win - 50%) x Fleksibilitas
    let maxPs = 0;
    for (const id of this.metaIds) {
      const [p, b, w] = snap.stats[id];
      const flex = 1 + 0.25 * (Math.max(this.laneCount(id), 1) - 1);
      const ps = (p + b) * (w - 0.5) * flex;
      this.psRaw.set(id, ps);
      maxPs = Math.max(maxPs, ps);
    }
    for (const [id, ps] of this.psRaw) this.psNorm.set(id, ps > 0 && maxPs > 0 ? ps / maxPs : 0);
  }

  readonly metaIds = new Set<number>();
  private readonly psRaw = new Map<number, number>();
  private readonly psNorm = new Map<number, number>();

  isMeta(id: number) {
    return this.metaIds.has(id);
  }
  /** Priority Score ternormalisasi 0..1 (0 jika bukan hero meta atau win rate <= 50%). */
  priorityN(id: number) {
    return this.psNorm.get(id) ?? 0;
  }
  contest(id: number) {
    const s = this.snap.stats[id];
    return s ? s[0] + s[1] : 0;
  }
  win(id: number) {
    return this.snap.stats[id]?.[2] ?? 0.5;
  }

  name(id: number) {
    return this.byId.get(id)?.name ?? `Hero ${id}`;
  }

  /** Meta ternormalisasi 0..1 (pick + ban + win rate). */
  meta(id: number) {
    return this.metaMap.get(id) ?? 0;
  }

  /** Probabilitas hero dimainkan di tiap lane (hero flex = beberapa lane). */
  laneProb(id: number): Partial<Record<Lane, number>> {
    const profile = this.lanes?.[id];
    if (profile) return laneProbs(profile);
    const lanes = this.byId.get(id)?.lanes ?? [];
    const w = LANE_WEIGHTS[lanes.length] ?? Array(lanes.length).fill(1 / lanes.length);
    const out: Partial<Record<Lane, number>> = {};
    lanes.forEach((l, i) => (out[l] = w[i]));
    return out;
  }

  /** Jumlah lane yang valid untuk hero ini. */
  laneCount(id: number) {
    return this.lanes?.[id] ? validLanes(this.lanes[id]).length : (this.byId.get(id)?.lanes.length ?? 1);
  }

  /** Keunggulan win rate a terhadap b (poin). Cadangan: relasi kurasi. */
  adv(a: number, b: number): number {
    const c = this.snap.counter;
    const v = c[a]?.[b];
    if (v !== undefined) return v;
    const r = c[b]?.[a];
    if (r !== undefined) return -r;
    const ha = this.byId.get(a);
    const hb = this.byId.get(b);
    if (ha?.strong.includes(b) || hb?.weak.includes(a)) return RELATION_FALLBACK;
    if (ha?.weak.includes(b) || hb?.strong.includes(a)) return -RELATION_FALLBACK;
    return 0;
  }

  /** Sinergi a dengan b (poin; negatif = buruk). */
  syn(a: number, b: number): number {
    const s = this.snap.synergy;
    const v = s[a]?.[b] ?? s[b]?.[a];
    if (v !== undefined) return v;
    if (this.byId.get(a)?.assist.includes(b) || this.byId.get(b)?.assist.includes(a)) return RELATION_FALLBACK;
    return 0;
  }
}

const LANE_WEIGHTS: Record<number, number[]> = {
  1: [1],
  2: [0.65, 0.35],
  3: [0.5, 0.3, 0.2],
  4: [0.4, 0.3, 0.2, 0.1],
};

/* ------------------------------------------------------------------ */
/* Lane tim: penugasan probabilistik                                   */
/* ------------------------------------------------------------------ */

export interface LaneState {
  /** peluang tiap lane masih kosong (0..1) */
  open: Record<Lane, number>;
  /** penugasan terbaik hero -> lane (null = tidak tertempatkan) */
  best: Map<number, Lane | null>;
}

/** `fixed`: lane yang dipilih pengguna di Draft Board, mengalahkan perkiraan. */
export function laneState(model: Model, picks: number[], fixed?: Map<number, Lane>): LaneState {
  const total: Record<Lane, number> = { exp: 0, mid: 0, gold: 0, jungle: 0, roam: 0 };
  let sum = 0;
  let bestW = -1;
  let best = new Map<number, Lane | null>();
  const cur = new Map<number, Lane | null>();

  const rec = (i: number, used: Set<Lane>, w: number) => {
    if (i === picks.length) {
      sum += w;
      used.forEach((l) => (total[l] += w));
      if (w > bestW) {
        bestW = w;
        best = new Map(cur);
      }
      return;
    }
    const id = picks[i];
    const chosen = fixed?.get(id);
    const lp: Partial<Record<Lane, number>> = chosen ? { [chosen]: 1 } : model.laneProb(id);
    for (const lane of LANES) {
      const p = lp[lane];
      if (!p || used.has(lane)) continue;
      used.add(lane);
      cur.set(id, lane);
      rec(i + 1, used, w * p);
      used.delete(lane);
    }
    cur.set(id, null);
    rec(i + 1, used, w * (chosen ? UNASSIGNED_WEIGHT ** 3 : UNASSIGNED_WEIGHT));
  };
  rec(0, new Set(), 1);

  const open = {} as Record<Lane, number>;
  for (const l of LANES) open[l] = sum > 0 ? 1 - total[l] / sum : 1;
  return { open, best };
}

const openList = (open: Record<Lane, number>, thr = 0.6) => LANES.filter((l) => open[l] >= thr);
const laneNames = (ls: Lane[]) => ls.map((l) => LANE_LABEL[l]).join(' / ');

/** Lane kosong tim yang bisa diisi hero ini (peluang kosong >= ambang). */
export function fillLanes(model: Model, id: number, open: Record<Lane, number>): Lane[] {
  const lp = model.laneProb(id);
  return LANES.filter((l) => (lp[l] ?? 0) > 0 && open[l] >= OPEN_LANE_THRESHOLD);
}

function roleFit(model: Model, id: number, open: Record<Lane, number>): number {
  const lp = model.laneProb(id);
  let f = 0;
  for (const l of LANES) f += (lp[l] ?? 0) * open[l];
  return f;
}

/* ------------------------------------------------------------------ */
/* Prediksi pick lawan                                                 */
/* ------------------------------------------------------------------ */

export interface PredictCtx {
  model: Model;
  enemyPicks: number[];
  ourPicks: number[];
  unavailable: Set<number>;
  /** nomor pick lawan yang diprediksi (1..5) */
  enemyPickNo: number;
  fixed?: Map<number, Lane>;
}

interface Part {
  weighted: number;
  reason: () => string | null;
}

export function predictPicks(ctx: PredictCtx): Scored[] {
  const { model, enemyPicks, ourPicks, unavailable } = ctx;
  const phase = ENEMY_WEIGHTS[clamp(ctx.enemyPickNo, 1, 5) - 1];
  const ls = laneState(model, enemyPicks, ctx.fixed);
  const open = ls.open;
  const openNow = openList(open);

  const cands = model.heroes.filter((h) => !unavailable.has(h.id));
  const rows = cands.map((h) => {
    const meta = model.meta(h.id);
    const role = roleFit(model, h.id, open);
    const synV = enemyPicks.map((p) => model.syn(h.id, p));
    const ctrV = ourPicks.map((p) => model.adv(h.id, p));
    const syn = norm(mean(synV));
    const ctr = norm(mean(ctrV));
    // IsLepas: hero meta yang belum diban/dipick (kandidat sudah difilter) dan bisa mengisi lane kosong lawan.
    const snap = model.priorityN(h.id) > 0 && fillLanes(model, h.id, open).length > 0;
    const ps = snap ? model.priorityN(h.id) : 0;
    const S = phase.w1 * meta + phase.w2 * role + phase.w3 * syn + phase.w4 * ctr + phase.w5 * ps;
    return { h, meta, role, syn, ctr, ps, snap, synV, ctrV, S };
  });

  const m = {
    meta: mean(rows.map((r) => r.meta)),
    role: mean(rows.map((r) => r.role)),
    syn: mean(rows.map((r) => r.syn)),
    ctr: mean(rows.map((r) => r.ctr)),
    ps: mean(rows.map((r) => r.ps)),
  };

  const mx = Math.max(...rows.map((r) => r.S));
  const exps = rows.map((r) => Math.exp((r.S - mx) / phase.T));
  const z = exps.reduce((a, b) => a + b, 0);

  const rowById = new Map(rows.map((r) => [r.h.id, r]));
  const out: Scored[] = rows.map((r, i) => ({ heroId: r.h.id, score: r.S, value: exps[i] / z, reasons: [], snap: r.snap }));
  out.sort((a, b) => b.value - a.value);

  out.slice(0, 12).forEach((o) => {
    const r = rowById.get(o.heroId)!;
    const parts: Part[] = [
      {
        weighted: phase.w5 * (r.ps - m.ps),
        reason: () => (r.snap ? `Hero meta lolos ban (contest ${fmtPct(model.contest(r.h.id), 0)}%)` : null),
      },
      {
        weighted: phase.w1 * (r.meta - m.meta),
        reason: () => {
          const s = model.snap.stats[r.h.id];
          return s && !r.snap ? `Meta kuat (pick ${fmtPct(s[0])}%, ban ${fmtPct(s[1])}%)` : null;
        },
      },
      {
        weighted: phase.w2 * (r.role - m.role),
        reason: () => {
          if (enemyPicks.length === 0 || r.role < 0.4) return null;
          const lp = model.laneProb(r.h.id);
          const fills = openNow.filter((l) => (lp[l] ?? 0) > 0);
          return fills.length ? `Lawan belum punya ${laneNames(fills)}` : null;
        },
      },
      {
        weighted: phase.w3 * (r.syn - m.syn),
        reason: () => {
          let bi = -1;
          r.synV.forEach((v, i) => (bi < 0 || v > r.synV[bi] ? (bi = i) : 0));
          return bi >= 0 && r.synV[bi] > 0 ? `Sinergi dengan ${model.name(enemyPicks[bi])} (${signedPct(r.synV[bi])})` : null;
        },
      },
      {
        weighted: phase.w4 * (r.ctr - m.ctr),
        reason: () => {
          let bi = -1;
          r.ctrV.forEach((v, i) => (bi < 0 || v > r.ctrV[bi] ? (bi = i) : 0));
          return bi >= 0 && r.ctrV[bi] > 0 ? `Counter ${model.name(ourPicks[bi])} (${signedPct(r.ctrV[bi])} win rate)` : null;
        },
      },
    ];
    o.reasons = pickReasons(parts);
  });
  return out;
}

function pickReasons(parts: Part[], max = 2): string[] {
  const res: string[] = [];
  for (const p of [...parts].sort((a, b) => b.weighted - a.weighted)) {
    if (p.weighted <= 0.05) continue;
    const t = p.reason();
    if (t) res.push(t);
    if (res.length >= max) break;
  }
  return res;
}

/* ------------------------------------------------------------------ */
/* Rekomendasi pick kita                                               */
/* ------------------------------------------------------------------ */

export interface RecommendCtx {
  model: Model;
  ourPicks: number[];
  enemyPicks: number[];
  unavailable: Set<number>;
  /** nomor pick kita yang direkomendasikan (1..5) */
  ourPickNo: number;
  /** sisa pick lawan SETELAH pick kita ini */
  enemyRemaining: number;
  lane: Lane | 'all';
  /** prediksi pick lawan berikutnya (urut turun, probabilitas) */
  predicted: Scored[];
  /** batasi ke hero pool pengguna (fase 2); kosong/undefined = semua hero */
  pool?: Set<number>;
  fixed?: Map<number, Lane>;
}

export interface PriorityHero {
  heroId: number;
  contest: number;
  win: number;
  /** teks alasan, mis. "Lolos ban, contest 72%" */
  reason: string;
  /** hero ini juga cocok untuk lane kosong lawan dan lawan masih punya pick */
  deny: boolean;
}
export interface PriorityInfo {
  /** hero meta lepas untuk lane pengguna: jadi rekomendasi #1 */
  banner?: PriorityHero;
  /** hero meta lepas, tetapi sangat ter-counter pick lawan yang terkunci */
  warning?: PriorityHero & { counterBy: number; counterAdv: number };
  /** hero meta lepas untuk lane kosong rekan setim (bukan lane pengguna) */
  team?: PriorityHero & { lanes: Lane[] };
}
export interface Recommendation {
  items: Scored[];
  priority: PriorityInfo;
}

export function recommendPicks(ctx: RecommendCtx): Recommendation {
  const { model, ourPicks, enemyPicks, unavailable, lane, predicted } = ctx;
  const enemyOpen = laneState(model, enemyPicks, ctx.fixed).open;
  const enemyHasTurns = enemyPicks.length < 5;
  const denyOf = (id: number) =>
    enemyHasTurns && model.priorityN(id) > 0 && fillLanes(model, id, enemyOpen).length > 0;
  const phase = OWN_WEIGHTS[clamp(ctx.ourPickNo, 1, 5) - 1];
  const ourOpen = laneState(model, ourPicks, ctx.fixed).open;
  const flexBonus = model.lanes ? (LANE_CONFIG.flexBonus[clamp(ctx.ourPickNo, 1, 5) - 1] ?? 0) : 0;
  const top = predicted.slice(0, 5);
  const topMass = top.reduce((s, p) => s + p.value, 0) || 1;
  const enemyP = new Map(predicted.map((p) => [p.heroId, p.value]));

  const cands = model.heroes.filter((h) => {
    if (unavailable.has(h.id)) return false;
    if (ctx.pool && ctx.pool.size && !ctx.pool.has(h.id)) return false;
    if (lane !== 'all' && !(model.laneProb(h.id)[lane] && model.laneProb(h.id)[lane]! >= 0.1)) return false;
    return true;
  });

  const rows = cands.map((h) => {
    const locked = enemyPicks.map((e) => model.adv(h.id, e));
    const c1 = norm(mean(locked));
    const predV = top.map((p) => model.adv(h.id, p.heroId));
    const c2 = norm(top.reduce((s, p, i) => s + (p.value / topMass) * predV[i], 0));
    const synV = ourPicks.map((p) => model.syn(h.id, p));
    const s3 = norm(mean(synV));
    const meta = model.meta(h.id);

    let risk = 0;
    let riskBy = -1;
    if (ctx.enemyRemaining > 0) {
      let expected = 0;
      let maxAdv = 0;
      for (const [eid, p] of enemyP) {
        if (eid === h.id) continue;
        const a = norm(model.adv(eid, h.id));
        if (a > 0) {
          expected += p * a;
          if (p * a > 0 && (riskBy < 0 || p * a > (enemyP.get(riskBy) ?? 0) * norm(model.adv(riskBy, h.id)))) riskBy = eid;
        }
      }
      for (const e of model.heroes) {
        if (unavailable.has(e.id) || e.id === h.id) continue;
        const a = norm(model.adv(e.id, h.id));
        if (a > maxAdv) maxAdv = a;
      }
      risk = 0.6 * expected + 0.4 * maxAdv * Math.min(1, ctx.enemyRemaining / 2);
    }

    const fit = roleFit(model, h.id, ourOpen);
    const rolePenalty = lane === 'all' && ourPicks.length > 0 ? OWN_ROLE_PENALTY * (1 - fit) : 0;
    const ps = model.priorityN(h.id); // IsLepas = 1: kandidat sudah bebas dari ban/pick
    const S =
      phase.a1 * c1 + phase.a2 * c2 + phase.a3 * s3 + phase.a4 * meta - phase.a5 * risk - rolePenalty + phase.a6 * ps + (model.laneCount(h.id) > 1 ? flexBonus : 0);
    return { h, locked, predV, synV, c1, c2, s3, meta, ps, risk, riskBy, fit, rolePenalty, S };
  });

  /* ----- Priority Pick ----- */
  const candIds = new Set(cands.map((c) => c.id));
  const priority: PriorityInfo = {};
  const prio = model.heroes
    .filter((h) => !unavailable.has(h.id) && model.priorityN(h.id) > 0 && fillLanes(model, h.id, ourOpen).length > 0)
    .sort((a, b) => model.priorityN(b.id) - model.priorityN(a.id));
  const toPrio = (id: number): PriorityHero => ({
    heroId: id,
    contest: model.contest(id),
    win: model.win(id),
    reason: `Lolos ban, contest ${fmtPct(model.contest(id), 0)}%`,
    deny: denyOf(id),
  });
  const worstCounter = (id: number) => {
    let worst = 0;
    let by = -1;
    for (const e of enemyPicks) {
      const a = model.adv(id, e);
      if (a < worst) (worst = a), (by = e);
    }
    return { worst, by };
  };
  for (const h of prio) {
    const forMe = candIds.has(h.id);
    const { worst, by } = worstCounter(h.id);
    const countered = worst < PRIORITY_COUNTER_LIMIT;
    if (forMe && countered) {
      if (!priority.warning && !priority.banner) priority.warning = { ...toPrio(h.id), counterBy: by, counterAdv: worst };
    } else if (forMe) {
      if (!priority.banner) priority.banner = toPrio(h.id);
    } else if (!countered && lane !== 'all' && !priority.team) {
      priority.team = { ...toPrio(h.id), lanes: fillLanes(model, h.id, ourOpen) };
    }
  }

  const ms = rows.map((r) => r.S);
  const mu = mean(ms);
  const sd = std(ms, mu);
  const m = {
    c1: mean(rows.map((r) => r.c1)),
    c2: mean(rows.map((r) => r.c2)),
    s3: mean(rows.map((r) => r.s3)),
    meta: mean(rows.map((r) => r.meta)),
    ps: mean(rows.map((r) => r.ps)),
    risk: mean(rows.map((r) => r.risk)),
  };

  const sorted = [...rows].sort((a, b) => b.S - a.S);
  // Banner Priority Pick: otomatis jadi rekomendasi #1
  if (priority.banner) {
    const i = sorted.findIndex((r) => r.h.id === priority.banner!.heroId);
    if (i > 0) sorted.unshift(...sorted.splice(i, 1));
  }
  const items = sorted.slice(0, 12).map((r, idx): Scored => {
    const isPrio = priority.banner?.heroId === r.h.id;
    const parts: Part[] = [
      {
        weighted: flexBonus > 0 && model.laneCount(r.h.id) > 1 ? flexBonus + 0.5 : 0,
        reason: () => `Flex pick: bisa ${flexLabel(model.lanes?.[r.h.id])}`,
      },
      {
        weighted: phase.a6 * (r.ps - m.ps) + (isPrio ? 100 : 0),
        reason: () => (r.ps > 0 ? `Hero meta lolos ban (contest ${fmtPct(model.contest(r.h.id), 0)}%)` : null),
      },
      {
        weighted: phase.a1 * (r.c1 - m.c1),
        reason: () => {
          let bi = -1;
          r.locked.forEach((v, i) => (bi < 0 || v > r.locked[bi] ? (bi = i) : 0));
          return bi >= 0 && r.locked[bi] > 0 ? `Counter ${model.name(enemyPicks[bi])} (${signedPct(r.locked[bi])} win rate)` : null;
        },
      },
      {
        weighted: phase.a2 * (r.c2 - m.c2),
        reason: () => {
          let bi = -1;
          r.predV.forEach((v, i) => (bi < 0 || v * top[i].value > r.predV[bi] * top[bi].value ? (bi = i) : 0));
          return bi >= 0 && r.predV[bi] > 0
            ? `Counter ${model.name(top[bi].heroId)}, kandidat pick lawan (${signedPct(r.predV[bi])})`
            : null;
        },
      },
      {
        weighted: phase.a3 * (r.s3 - m.s3),
        reason: () => {
          let bi = -1;
          r.synV.forEach((v, i) => (bi < 0 || v > r.synV[bi] ? (bi = i) : 0));
          return bi >= 0 && r.synV[bi] > 0 ? `Sinergi dengan ${model.name(ourPicks[bi])} (${signedPct(r.synV[bi])})` : null;
        },
      },
      {
        weighted: phase.a4 * (r.meta - m.meta),
        reason: () => {
          const s = model.snap.stats[r.h.id];
          return s && r.ps === 0 ? `Meta kuat (pick ${fmtPct(s[0])}%, win ${fmtPct(s[2])}%)` : null;
        },
      },
      {
        weighted: phase.a5 * (m.risk - r.risk),
        reason: () =>
          ctx.enemyRemaining === 0
            ? 'Last pick: lawan tidak bisa membalas'
            : r.risk < m.risk
              ? 'Sulit di-counter pick lawan berikutnya'
              : null,
      },
      {
        weighted: lane === 'all' ? OWN_ROLE_PENALTY * (r.fit - 0.5) : 0,
        reason: () => {
          const lp = model.laneProb(r.h.id);
          const fills = openList(ourOpen).filter((l) => (lp[l] ?? 0) > 0);
          return ourPicks.length > 0 && fills.length ? `Mengisi lane kosong: ${laneNames(fills)}` : null;
        },
      },
    ];
    let reasons = pickReasons(parts);
    if (ctx.enemyRemaining === 0 && !reasons.includes('Last pick: lawan tidak bisa membalas') && reasons.length) {
      reasons = [reasons[0], 'Last pick: lawan tidak bisa membalas'];
    }
    const laneOfHero = lane !== 'all' ? lane : undefined;
    let value = Math.round(100 / (1 + Math.exp(-(r.S - mu) / sd)));
    if (isPrio && idx === 0 && sorted[1]) {
      value = Math.max(value, Math.round(100 / (1 + Math.exp(-(sorted[1].S - mu) / sd))));
    }
    return {
      heroId: r.h.id,
      score: r.S,
      value,
      reasons,
      lane: laneOfHero,
      priority: isPrio,
      deny: denyOf(r.h.id),
    };
  });
  return { items, priority };
}

/* ------------------------------------------------------------------ */
/* Saran ban                                                           */
/* ------------------------------------------------------------------ */

export interface BanCtx {
  model: Model;
  /** sisi yang melakukan ban = "kita" */
  ourPicks: number[];
  enemyPicks: number[];
  unavailable: Set<number>;
  fixed?: Map<number, Lane>;
}

/**
 * Saran ban: hero meta yang masih lepas, diurutkan dari Priority Score tertinggi.
 * Di ban fase 2 (sudah ada pick), hero yang mengisi lane kosong lawan didahulukan.
 * Jika hero meta lepas kurang dari `limit`, sisanya diisi dari prediksi pick lawan.
 * `value` = skor ancaman 0..100 (hero meta 50..100, pengisi dari prediksi 0..50).
 */
export function suggestBans(ctx: BanCtx, limit = 5): Scored[] {
  const { model, enemyPicks, ourPicks, unavailable } = ctx;
  const phase2 = enemyPicks.length + ourPicks.length > 0;
  const enemyOpen = laneState(model, enemyPicks, ctx.fixed).open;
  const predicted = predictPicks({
    fixed: ctx.fixed,
    model,
    enemyPicks,
    ourPicks,
    unavailable,
    enemyPickNo: clamp(enemyPicks.length + 1, 1, 5),
  });

  const meta = model.heroes
    .filter((h) => !unavailable.has(h.id) && model.priorityN(h.id) > 0)
    .map((h) => ({ h, fills: fillLanes(model, h.id, enemyOpen), ps: model.priorityN(h.id) }))
    .sort((a, b) => {
      if (phase2 && (a.fills.length > 0) !== (b.fills.length > 0)) return a.fills.length > 0 ? -1 : 1;
      return b.ps - a.ps;
    });

  const out: Scored[] = meta.map(({ h, fills, ps }) => {
    const reasons = [`Lolos ban, contest ${fmtPct(model.contest(h.id), 0)}%, win ${fmtPct(model.win(h.id))}%`];
    if (phase2 && fills.length > 0) reasons.push(`Mengisi lane kosong lawan: ${laneNames(fills)}`);
    return { heroId: h.id, score: ps, value: Math.round(50 + 50 * ps), reasons };
  });

  if (out.length < limit) {
    const have = new Set(out.map((o) => o.heroId));
    const fill = predicted.filter((p) => !have.has(p.heroId)).slice(0, limit - out.length);
    const top = fill[0]?.value || 1;
    for (const p of fill) out.push({ ...p, value: Math.round((50 * p.value) / top) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Ringkasan                                                           */
/* ------------------------------------------------------------------ */

export interface LaneMatchup {
  lane: Lane;
  blue: number | null;
  red: number | null;
  /** keunggulan biru atas merah (poin win rate); null jika salah satu kosong */
  blueAdv: number | null;
}

export function summarize(model: Model, blue: number[], red: number[], fixed?: Map<number, Lane>) {
  const bl = laneState(model, blue, fixed).best;
  const rl = laneState(model, red, fixed).best;
  const laneHero = (m: Map<number, Lane | null>, lane: Lane) => {
    for (const [id, l] of m) if (l === lane) return id;
    return null;
  };
  const matchups: LaneMatchup[] = LANES.map((lane) => {
    const b = laneHero(bl, lane);
    const r = laneHero(rl, lane);
    return { lane, blue: b, red: r, blueAdv: b !== null && r !== null ? model.adv(b, r) : null };
  });
  const unplaced = (m: Map<number, Lane | null>) => [...m].filter(([, l]) => l === null).map(([id]) => id);
  return { matchups, unplacedBlue: unplaced(bl), unplacedRed: unplaced(rl) };
}

export function teamRoles(model: Model, picks: number[]) {
  const roles = new Set<string>();
  picks.forEach((id) => model.byId.get(id)?.roles.forEach((r) => roles.add(r)));
  return roles;
}

export { signedPct };
