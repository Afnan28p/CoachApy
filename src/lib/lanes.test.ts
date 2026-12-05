import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Model, laneState, predictPicks, recommendPicks, summarize } from './engine';
import type { HeroLanesFile } from './lanes';
import { buildProfile, flexLabel, laneProbs, validLanes } from './lanes';
import type { Hero, HeroesFile, Lane, Snapshot } from '../types';

const mk = (id: number, name: string, lanes: Lane[]): Hero => ({ id, name, head: '', roles: [], lanes, assist: [], strong: [], weak: [] });
const file = (pro: HeroLanesFile['pro']): HeroLanesFile => ({ generatedAt: 'x', seasons: [], agreement: 0.9, pro });
const lanesOf = (h?: { lanes: { lane: Lane; valid: boolean }[] }) => h?.lanes.filter((l) => l.valid).map((l) => l.lane);

describe('profil lane', () => {
  const masha = mk(1, 'Masha', ['exp']);
  const kimmy = mk(2, 'Kimmy', ['mid', 'gold']);
  const solo = mk(3, 'Solo', ['jungle']);
  const data = file({ 1: { roam: 27, exp: 9, gold: 4 }, 2: { mid: 67, gold: 10 }, 3: { jungle: 40 } });

  it('hero satu lane tetap satu lane', () => {
    const p = buildProfile([solo], data, 'pro');
    expect(lanesOf(p[3])).toEqual(['jungle']);
    expect(p[3].lanes[0].primary).toBe(true);
  });
  it('mode Pro: lane utama dari data, di bawah 15% tidak valid', () => {
    const p = buildProfile([masha, kimmy], data, 'pro');
    expect(lanesOf(p[1])).toEqual(['roam', 'exp']);
    expect(p[1].lanes[0]).toMatchObject({ lane: 'roam', primary: true });
    expect(p[1].lanes.find((l) => l.lane === 'gold')).toMatchObject({ valid: false, share: 0.1 });
    expect(p[1].source).toBe('mpl');
    expect(lanesOf(p[2])).toEqual(['mid']); // Gold 13%
  });
  it('mode Ranked: lane resmi tidak pernah hilang, lane MPL ikut masuk', () => {
    const p = buildProfile([masha, kimmy], data, 'ranked');
    expect(lanesOf(p[1])).toEqual(['roam', 'exp']);
    expect(lanesOf(p[2])).toEqual(['mid', 'gold']);
    expect(p[2].source).toBe('rone+mpl');
  });
  it('sampel kecil memakai lane resmi', () => {
    const p = buildProfile([kimmy], file({ 2: { roam: 3 } }), 'pro');
    expect(p[2].source).toBe('rone');
    expect(lanesOf(p[2])).toEqual(['mid', 'gold']);
  });
  it('ambang bisa diatur', () => {
    const p = buildProfile([kimmy], data, 'pro', {}, { minShare: 0.1, minSample: 8, flexBonus: [] });
    expect(lanesOf(p[2])).toEqual(['mid', 'gold']);
  });
  it('override manual menang atas data dan ditandai', () => {
    const p = buildProfile([masha], data, 'pro', { 1: { lanes: ['gold', 'mid'], primary: 'mid' } });
    expect(p[1].source).toBe('manual');
    expect(lanesOf(p[1])).toEqual(['mid', 'gold']);
    expect(p[1].lanes[0].primary).toBe(true);
  });
  it('peluang mesin draft hanya dari lane valid dan totalnya 1', () => {
    const p = buildProfile([masha], data, 'pro');
    const pr = laneProbs(p[1]);
    expect(pr.gold).toBeUndefined();
    expect((pr.roam ?? 0) + (pr.exp ?? 0)).toBeCloseTo(1);
    expect(flexLabel(p[1])).toBe('Roam atau EXP');
    expect(validLanes(undefined)).toEqual([]);
  });
});

describe('mesin draft dengan hero flex', () => {
  const heroes = (JSON.parse(readFileSync('public/data/heroes.json', 'utf8')) as HeroesFile).heroes;
  const snap = JSON.parse(readFileSync('public/data/snapshot-mythic-7d.json', 'utf8')) as Snapshot;
  const id = (n: string) => heroes.find((h) => h.name === n)!.id;
  const flexFile = file({
    [id('Cici')]: { gold: 60, exp: 40 },
    [id('Lancelot')]: { jungle: 40 },
    [id('Kadita')]: { mid: 40 },
    [id('Atlas')]: { roam: 40 },
    [id('Sora')]: { exp: 40 },
    [id('Granger')]: { gold: 40 },
  });
  const model = new Model(heroes, snap, buildProfile(heroes, flexFile, 'pro'));

  it('lane hero flex belum dianggap terisi', () => {
    const { open } = laneState(model, [id('Cici')]);
    expect(open.gold).toBeGreaterThan(0.3);
    expect(open.gold).toBeLessThan(0.5);
    expect(open.exp).toBeGreaterThan(0.5);
  });
  it('hero lain mempersempit kemungkinan: Sora di EXP mendorong Cici ke Gold', () => {
    const s = laneState(model, [id('Cici'), id('Sora')]);
    expect(s.best.get(id('Cici'))).toBe('gold');
    expect(s.open.gold).toBeLessThan(0.15);
  });
  it('lima hero tersusun ke lima lane', () => {
    const picks = ['Cici', 'Lancelot', 'Kadita', 'Atlas', 'Granger'].map(id);
    const best = laneState(model, picks).best;
    expect(best.get(id('Cici'))).toBe('exp');
    expect(new Set(best.values()).size).toBe(5);
  });
  it('lane pilihan pengguna mengalahkan perkiraan', () => {
    const fixed = new Map<number, Lane>([[id('Cici'), 'exp']]);
    const s = laneState(model, [id('Cici')], fixed);
    expect(s.best.get(id('Cici'))).toBe('exp');
    expect(s.open.exp).toBeLessThan(0.05);
    expect(s.open.gold).toBe(1);
    expect(summarize(model, [id('Cici')], [], fixed).matchups.find((m) => m.lane === 'exp')?.blue).toBe(id('Cici'));
  });
  it('prediksi menyesuaikan lane kosong lawan', () => {
    const gold = (fixedLane: Lane) => {
      const enemy = [id('Cici')];
      const p = predictPicks({ model, ourPicks: [], enemyPickNo: 2, enemyPicks: enemy, unavailable: new Set(enemy), fixed: new Map([[id('Cici'), fixedLane]]) });
      return p.find((x) => x.heroId === id('Granger'))!.value;
    };
    expect(gold('exp')).toBeGreaterThan(gold('gold'));
  });
  it('hero flex dapat nilai tambah dan alasan di awal draft, tidak di akhir', () => {
    const rec = (no: number) =>
      recommendPicks({ model, ourPicks: [], enemyPicks: [], unavailable: new Set(), ourPickNo: no, enemyRemaining: 5, lane: 'gold', predicted: [] }).items.find((x) => x.heroId === id('Cici'));
    expect(rec(1)?.reasons.join()).toContain('Flex pick: bisa Gold atau EXP');
    expect(rec(5)?.reasons.join() ?? '').not.toContain('Flex pick');
  });
  it('tanpa profil, tidak ada nilai tambah flex', () => {
    const plain = new Model(heroes, snap);
    const r = recommendPicks({ model: plain, ourPicks: [], enemyPicks: [], unavailable: new Set(), ourPickNo: 1, enemyRemaining: 5, lane: 'all', predicted: [] });
    expect(r.items.flatMap((x) => x.reasons).join()).not.toContain('Flex pick');
  });
});
