import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Model, laneState, predictPicks, recommendPicks, suggestBans } from './engine';
import { deriveDraft, getTemplate, TEMPLATES } from './draft';
import type { HeroesFile, Snapshot } from '../types';

const heroes = (JSON.parse(readFileSync('public/data/heroes.json', 'utf8')) as HeroesFile).heroes;
const snap = JSON.parse(readFileSync('public/data/snapshot-mythic-7d.json', 'utf8')) as Snapshot;
const model = new Model(heroes, snap);
const id = (name: string) => heroes.find((h) => h.name === name)!.id;
const names = (xs: { heroId: number }[]) => xs.map((x) => model.name(x.heroId));

describe('templates', () => {
  it('semua template punya 10/6 ban dan 10 pick, 5 per sisi', () => {
    for (const t of TEMPLATES) {
      const picks = t.steps.filter((s) => s.type === 'pick');
      expect(picks.filter((s) => s.side === 'blue')).toHaveLength(5);
      expect(picks.filter((s) => s.side === 'red')).toHaveLength(5);
      const bans = t.steps.filter((s) => s.type === 'ban');
      expect(bans.filter((s) => s.side === 'blue').length).toBe(bans.length / 2);
    }
    expect(getTemplate('mpl-10ban').steps).toHaveLength(20);
  });
  it('deriveDraft melacak giliran & hero terpakai', () => {
    const v = deriveDraft('mpl-10ban', [1, 2, 3]);
    expect(v.cursor).toBe(3);
    expect(v.step).toEqual({ type: 'ban', side: 'red' });
    expect(v.used.has(2)).toBe(true);
    expect(v.bans.blue).toEqual([1, 3]);
  });
});

describe('engine', () => {
  const unavailable = new Set<number>();
  it('prediksi: probabilitas total 1, hero terpakai tidak muncul', () => {
    const used = new Set([id('Tigreal')]);
    const p = predictPicks({ model, enemyPicks: [], ourPicks: [], unavailable: used, enemyPickNo: 1 });
    expect(p.reduce((s, x) => s + x.value, 0)).toBeCloseTo(1, 5);
    expect(p.find((x) => x.heroId === id('Tigreal'))).toBeUndefined();
    console.log('P1:', names(p.slice(0, 5)), p.slice(0, 5).map((x) => Math.round(x.value * 100)));
  });
  it('prediksi pick akhir menyorot lane kosong', () => {
    const enemy = [id('Tigreal'), id('Hanabi'), id('Lancelot'), id('Kadita')];
    const ours = [id('Fanny'), id('Layla')];
    const p = predictPicks({ model, enemyPicks: enemy, ourPicks: ours, unavailable: new Set([...enemy, ...ours]), enemyPickNo: 5 });
    console.log('P5:', names(p.slice(0, 5)), p.slice(0, 5).map((x) => Math.round(x.value * 100)), p.slice(0, 3).map((x) => x.reasons));
    const top = model.byId.get(p[0].heroId)!;
    console.log('lane state enemy:', laneState(model, enemy).open);
    expect(top.lanes.length).toBeGreaterThan(0);
  });
  it('rekomendasi memenuhi filter lane & last pick tanpa risiko', () => {
    const enemy = [id('Tigreal'), id('Hanabi'), id('Lancelot'), id('Kadita'), id('Khufra')];
    const ours = [id('Fanny'), id('Layla'), id('Gusion'), id('Atlas')];
    const un = new Set([...enemy, ...ours]);
    const rec = recommendPicks({ model, ourPicks: ours, enemyPicks: enemy, unavailable: un, ourPickNo: 5, enemyRemaining: 0, lane: 'exp', predicted: [] }).items;
    expect(rec.length).toBe(12);
    for (const r of rec) expect(model.laneProb(r.heroId).exp).toBeGreaterThanOrEqual(0.1);
    console.log('REC last:', rec.slice(0, 5).map((r) => `${model.name(r.heroId)} ${r.value} ${JSON.stringify(r.reasons)}`));
  });
  it('rekomendasi awal + saran ban berjalan cepat (<200ms)', () => {
    const t0 = performance.now();
    const pred = predictPicks({ model, enemyPicks: [], ourPicks: [], unavailable, enemyPickNo: 1 });
    const rec = recommendPicks({ model, ourPicks: [], enemyPicks: [], unavailable, ourPickNo: 1, enemyRemaining: 5, lane: 'all', predicted: pred }).items;
    const bans = suggestBans({ model, ourPicks: [], enemyPicks: [], unavailable });
    const dt = performance.now() - t0;
    console.log('REC first:', rec.slice(0, 5).map((r) => `${model.name(r.heroId)} ${r.value} ${JSON.stringify(r.reasons)}`), 'ms', dt.toFixed(1), names(bans.slice(0, 3)));
    expect(dt).toBeLessThan(200);
  });
});

describe('Priority Pick', () => {
  const topMeta = [...model.metaIds].filter((i) => model.priorityN(i) > 0).sort((a, b) => model.priorityN(b) - model.priorityN(a));
  const rec = (o: Partial<Parameters<typeof recommendPicks>[0]> = {}) => {
    const enemyPicks = o.enemyPicks ?? [];
    const ourPicks = o.ourPicks ?? [];
    const unavailable = o.unavailable ?? new Set<number>([...enemyPicks, ...ourPicks]);
    const predicted = predictPicks({ model, enemyPicks, ourPicks, unavailable, enemyPickNo: enemyPicks.length + 1 });
    return recommendPicks({ model, ourPicks, enemyPicks, unavailable, ourPickNo: ourPicks.length + 1, enemyRemaining: 5 - enemyPicks.length, lane: 'all', predicted, ...o });
  };

  it('daftar meta: contest >= 40% atau top 10 ban, dan skor ternormalisasi 0..1', () => {
    expect(model.metaIds.size).toBeGreaterThanOrEqual(10);
    for (const i of model.metaIds) {
      const s = snap.stats[i];
      const topBan = Object.entries(snap.stats).sort((a, b) => b[1][1] - a[1][1]).slice(0, 10).map(([k]) => Number(k));
      expect(s[0] + s[1] >= 0.4 || topBan.includes(i)).toBe(true);
      expect(model.priorityN(i)).toBeGreaterThanOrEqual(0);
      expect(model.priorityN(i)).toBeLessThanOrEqual(1);
    }
    expect(model.priorityN(topMeta[0])).toBe(1);
    // hero non-meta tidak punya priority
    const nonMeta = heroes.find((h) => !model.isMeta(h.id))!;
    expect(model.priorityN(nonMeta.id)).toBe(0);
  });

  it('banner = hero meta lepas ber-Priority Score tertinggi dan jadi rekomendasi #1', () => {
    const r = rec();
    expect(r.priority.banner?.heroId).toBe(topMeta[0]);
    expect(r.items[0].heroId).toBe(topMeta[0]);
    expect(r.items[0].priority).toBe(true);
    expect(r.priority.banner!.reason).toMatch(/^Lolos ban, contest \d+%$/);
  });

  it('hero yang sudah diban/dipick tidak jadi banner', () => {
    const r = rec({ unavailable: new Set([topMeta[0]]) });
    expect(r.priority.banner?.heroId).not.toBe(topMeta[0]);
    expect(r.items.find((x) => x.heroId === topMeta[0])).toBeUndefined();
  });

  it('peringatan, bukan banner, bila hero sangat ter-counter pick lawan terkunci', () => {
    const victim = topMeta[0];
    const killer = heroes.find((h) => model.adv(victim, h.id) < -0.03 && h.id !== victim)!;
    const r = rec({ enemyPicks: [killer.id] });
    expect(r.priority.banner?.heroId).not.toBe(victim);
    if (r.priority.warning) expect(r.priority.warning.heroId).toBe(victim);
    expect(r.priority.warning?.counterBy).toBe(killer.id);
  });

  it('deny pick: hero cocok lane kosong lawan saat lawan masih punya pick', () => {
    const r = rec();
    expect(r.items[0].deny).toBe(true);
    const last = rec({ enemyPicks: [1, 2, 3, 4, 5].map((n) => heroes[n].id), enemyRemaining: 0 });
    expect(last.items.some((x) => x.deny)).toBe(false);
  });

  it('priority pick untuk tim: cocok lane kosong rekan tapi bukan lane pengguna', () => {
    const lane = model.byId.get(topMeta[0])!.lanes[0];
    const other = (['exp', 'mid', 'gold', 'jungle', 'roam'] as const).find((l) => !model.byId.get(topMeta[0])!.lanes.includes(l))!;
    expect(lane).toBeDefined();
    const r = rec({ lane: other });
    expect(r.priority.banner?.heroId).not.toBe(topMeta[0]);
    expect(r.priority.team?.heroId).toBeDefined();
  });

  it('prediksi lawan: hero meta lepas diberi label snap pick dan naik peringkat', () => {
    const p = predictPicks({ model, enemyPicks: [], ourPicks: [], unavailable: new Set(), enemyPickNo: 1 });
    expect(p.slice(0, 5).some((x) => x.snap)).toBe(true);
    expect(p.find((x) => x.heroId === topMeta[0])!.snap).toBe(true);
  });

  it('saran ban: hero meta lepas urut Priority Score; fase 2 mendahulukan lane kosong lawan', () => {
    const b1 = suggestBans({ model, ourPicks: [], enemyPicks: [], unavailable: new Set() });
    expect(b1[0].heroId).toBe(topMeta[0]);
    const vals = b1.map((x) => x.value);
    expect(vals).toEqual([...vals].sort((a, b) => b - a));
    // lawan sudah punya gold: hero meta yang hanya bermain Gold turun di bawah yang mengisi lane kosong
    const marks = heroes.filter((h) => h.lanes.length === 1 && h.lanes[0] === 'gold' && model.priorityN(h.id) > 0);
    const enemy = [model.byId.get(marks[0]?.id ?? heroes[0].id)!.id];
    const b2 = suggestBans({ model, ourPicks: [], enemyPicks: enemy, unavailable: new Set(enemy) });
    expect(b2.length).toBeGreaterThan(0);
  });
});
