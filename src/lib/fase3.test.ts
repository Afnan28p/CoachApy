import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aiChoose, trainerAdvice } from './aiDraft';
import { deriveDraft } from './draft';
import { Model } from './engine';
import { decodeShare, encodeShare } from './share';
import { SMALL_SAMPLE, topBans, topPicks, winRate } from './scouting';
import type { TeamProfile } from './scouting';
import {
  addMember,
  addTeam,
  emptyState,
  exportTeam,
  importTeam,
  isValidTeam,
  newPlay,
  newScrim,
  parseTime,
  removeMember,
  safeUrl,
  setPool,
  teamPoolIds,
  upgradeTeam,
  upsertPlay,
  upsertScrim,
  vodAt,
} from './workspace';
import type { HeroesFile, Snapshot } from '../types';

const heroes = (JSON.parse(readFileSync('public/data/heroes.json', 'utf8')) as HeroesFile).heroes;
const snap = JSON.parse(readFileSync('public/data/snapshot-mythic-7d.json', 'utf8')) as Snapshot;
const model = new Model(heroes, snap);

describe('scouting', () => {
  const t: TeamProfile = {
    region: 'ID', season: 18, team: 'ONIC', games: 20, wins: 12, blue: [10, 7], red: [10, 5], lastDate: null,
    picks: { '1': [8, 6], '2': [8, 2], '3': [1, 1] }, bans: { '4': 15, '5': 3 }, bannedBy: { '6': 9 },
  };
  it('hero teratas urut pick lalu kemenangan', () => {
    expect(topPicks(t).map((x) => x.id)).toEqual([1, 2, 3]);
    expect(topPicks(t)[0].rate).toBeCloseTo(0.4);
    expect(topPicks(t, 1)).toHaveLength(1);
  });
  it('ban teratas dengan porsi game', () => {
    expect(topBans(t.bans, t.games)[0]).toMatchObject({ id: 4, count: 15, rate: 0.75 });
  });
  it('win rate kosong bila belum ada game', () => {
    expect(winRate(0, 0)).toBeNull();
    expect(winRate(10, 7)).toBeCloseTo(0.7);
    expect(SMALL_SAMPLE).toBeGreaterThan(0);
  });
});

describe('AI lawan', () => {
  const finish = (level: 'easy' | 'hard', seed: number) => {
    let s = seed;
    const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const actions: number[] = [];
    for (;;) {
      const v = deriveDraft('mpl-10ban', actions);
      if (v.done) return v;
      actions.push(aiChoose(model, v, v.step!.side, level, rng));
    }
  };
  it('menyelesaikan draft penuh tanpa hero kembar', () => {
    for (const level of ['easy', 'hard'] as const) {
      const v = finish(level, 7);
      expect(v.picks.blue).toHaveLength(5);
      expect(v.picks.red).toHaveLength(5);
      expect(v.used.size).toBe(20);
    }
  });
  it('level sulit selalu sama, level mudah bervariasi', () => {
    expect(finish('hard', 1).picks.red).toEqual(finish('hard', 999).picks.red);
    const runs = new Set([1, 2, 3, 4, 5, 6].map((x) => finish('easy', x * 7919).picks.red.join()));
    expect(runs.size).toBeGreaterThan(1);
  });
  it('tidak pernah memilih hero yang sudah dipakai', () => {
    const v = deriveDraft('mpl-10ban', heroes.slice(0, 7).map((h) => h.id));
    expect(v.used.has(aiChoose(model, v, 'red', 'hard'))).toBe(false);
  });
  it('petunjuk latihan: 5 hero yang masih tersedia', () => {
    const v = deriveDraft('mpl-10ban', heroes.slice(0, 6).map((h) => h.id));
    const a = trainerAdvice(model, v, 'blue');
    expect(a).toHaveLength(5);
    expect(a.some((x) => v.used.has(x.heroId))).toBe(false);
  });
});

describe('hero pool, playbook, scrim', () => {
  const team = () => addMember(addTeam(emptyState(), 'A').teams[0], 'Rio', 'player');
  it('pool tim menggabungkan pool semua anggota tanpa kembar', () => {
    let t = addMember(team(), 'Budi', 'player');
    t = setPool(t, t.members[0].id, [{ hero: 1, comfort: 3 }, { hero: 2, comfort: 1 }]);
    t = setPool(t, t.members[1].id, [{ hero: 2, comfort: 2 }]);
    expect(teamPoolIds(t).sort()).toEqual([1, 2]);
  });
  it('menghapus anggota membersihkan catatan scrimnya', () => {
    let t = team();
    const id = t.members[0].id;
    t = upsertScrim(t, { ...newScrim('RRQ', '2026-11-04'), playerNotes: { [id]: 'telat rotasi' } });
    expect(removeMember(t, id).scrims[0].playerNotes).toEqual({});
  });
  it('tim versi lama tetap terbaca dan bisa diimpor', () => {
    const old = { id: 'x', name: 'Lama', members: [{ id: 'm', name: 'Rio', role: 'player' }], boards: [], plans: [], createdAt: 0 };
    expect(isValidTeam(old)).toBe(false);
    expect(isValidTeam(upgradeTeam(old))).toBe(true);
    const s = importTeam(emptyState(), JSON.stringify({ format: 'coach-apy-team', team: old }));
    expect(s.teams[0].members[0].pool).toEqual([]);
    expect(s.teams[0].playbook).toEqual([]);
  });
  it('cadangan membawa playbook dan scrim', () => {
    const t = upsertScrim(upsertPlay(team(), newPlay('Comp burst')), newScrim('RRQ', '2026-11-04'));
    const back = importTeam(emptyState(), exportTeam(t)).teams[0];
    expect(back.playbook[0].title).toBe('Comp burst');
    expect(back.scrims[0].opponent).toBe('RRQ');
  });
  it('playbook bisa dibagikan lewat link', async () => {
    const play = newPlay('Rotasi level 1');
    expect(await decodeShare(await encodeShare({ kind: 'play', play, team: 'A' }))).toEqual({ kind: 'play', play, team: 'A' });
  });
});

describe('link VOD', () => {
  it('hanya http(s) yang diterima', () => {
    expect(safeUrl('https://youtu.be/abc')).toBe('https://youtu.be/abc');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,x')).toBeNull();
    expect(safeUrl('bukan url')).toBeNull();
  });
  it('penanda waktu', () => {
    expect(parseTime('12:34')).toBe(754);
    expect(parseTime('1:02:03')).toBe(3723);
    expect(parseTime('abc')).toBeNull();
  });
  it('YouTube mendapat parameter waktu, situs lain tidak', () => {
    expect(vodAt('https://www.youtube.com/watch?v=x', '1:30')).toBe('https://www.youtube.com/watch?v=x&t=90s');
    expect(vodAt('https://youtu.be/x', '0:10')).toBe('https://youtu.be/x?t=10s');
    expect(vodAt('https://example.com/v', '1:30')).toBe('https://example.com/v');
    expect(vodAt('javascript:alert(1)', '1:30')).toBeNull();
  });
});
