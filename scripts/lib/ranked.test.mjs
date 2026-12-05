import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SourceUnavailable,
  addMlbbhubMatchups,
  addRoneHero,
  buildSlugMaps,
  fetchMlbbhubSnapshot,
  normalizeMlbbhubStats,
  normalizeRoneRank,
  roneLooksUnavailable,
  slugify,
} from './ranked.mjs';

const heroes = [
  { id: 1, name: 'Masha' },
  { id: 2, name: 'Yi Sun-shin' },
  { id: 3, name: "Chang'e" },
  { id: 4, name: 'Popol and Kupa' },
  { id: 104, name: 'Gloo' },
  { id: 34, name: 'Estes' },
];
const { slugToId } = buildSlugMaps(heroes);

describe('slugify', () => {
  it('mengikuti gaya slug MLBBHub', () => {
    expect(slugify('Yi Sun-shin')).toBe('yi-sun-shin');
    expect(slugify("Chang'e")).toBe('change');
    expect(slugify('Popol and Kupa')).toBe('popol-and-kupa');
    expect(slugify('X.Borg')).toBe('x-borg'); // regresi: titik menjadi pemisah, bukan dibuang
  });
});

describe('Rone', () => {
  it('normalizeRoneRank membaca pecahan apa adanya', () => {
    const data = {
      records: [{ data: { main_heroid: 60, main_hero_appearance_rate: 0.026979, main_hero_ban_rate: 0.060235, main_hero_win_rate: 0.527644 } }],
    };
    expect(normalizeRoneRank(data)).toEqual({ 60: [0.027, 0.0602, 0.5276] });
  });
  it('addRoneHero: sub_hero meng-counter hero utama, sub_hero_last di-counter hero utama', () => {
    const counter = {};
    const synergy = {};
    addRoneHero(
      counter,
      synergy,
      60,
      { sub_hero: [{ heroid: 94, increase_win_rate: 0.0358 }], sub_hero_last: [{ heroid: 20, increase_win_rate: -0.0337 }] },
      { sub_hero: [{ heroid: 10, increase_win_rate: 0.015 }], sub_hero_last: [{ heroid: 114, increase_win_rate: -0.2052 }] },
    );
    expect(counter[94][60]).toBe(0.0358); // 94 unggul atas 60
    expect(counter[60][20]).toBe(0.0337); // 60 unggul atas 20
    expect(synergy[60]).toEqual({ 10: 0.015, 114: -0.2052 });
  });
  it('mendeteksi status limited/maintenance/kode error', () => {
    expect(roneLooksUnavailable({ status: 'limited' })).toBe(true);
    expect(roneLooksUnavailable({ detail: 'Server in maintenance' })).toBe(true);
    expect(roneLooksUnavailable({ code: 500 })).toBe(true);
    expect(roneLooksUnavailable({ code: 0, message: 'OK', data: {} })).toBe(false);
  });
});

describe('MLBBHub', () => {
  const sample = {
    heroes: [
      { slug: 'masha', winRate: 60.54, pickRate: 0.4, banRate: 22.09 },
      { slug: 'yi-sun-shin', winRate: 50, pickRate: 1, banRate: 2 },
      { slug: 'hero-baru', winRate: 50, pickRate: 1, banRate: 2 },
    ],
    rank: 'mythic',
    period: '7',
    available: true,
    lastUpdated: '2026-11-03T14:27:37.070Z',
    stale: false,
  };

  it('mengubah persen ke pecahan dan memetakan slug ke ID', () => {
    const r = normalizeMlbbhubStats(sample, slugToId, { rank: 'mythic', days: 7 });
    expect(r.stats[1]).toEqual([0.004, 0.2209, 0.6054]);
    expect(r.stats[2]).toEqual([0.01, 0.02, 0.5]);
    expect(r.unmatched).toEqual(['hero-baru']);
  });
  it('menolak tier yang diganti diam-diam menjadi "all" (honor/glory tidak didukung)', () => {
    expect(() => normalizeMlbbhubStats({ ...sample, rank: 'all' }, slugToId, { rank: 'glory', days: 7 })).toThrow(SourceUnavailable);
  });
  it('menolak periode yang berbeda', () => {
    expect(() => normalizeMlbbhubStats({ ...sample, period: '30' }, slugToId, { rank: 'mythic', days: 7 })).toThrow(/periode/);
  });
  it('matchup: bestMatchups = hero yang meng-counter, worstMatchups = hero yang di-counter', () => {
    const counter = {};
    addMlbbhubMatchups(counter, 1, {
      matchups: {
        bestMatchups: [{ heroId: 104, increaseWinRate: 0.036 }],
        worstMatchups: [{ heroId: 34, increaseWinRate: -0.0335 }],
      },
    });
    expect(counter[104][1]).toBe(0.036);
    expect(counter[1][34]).toBe(0.0335);
  });

  describe('fetchMlbbhubSnapshot', () => {
    afterEach(() => vi.unstubAllGlobals());
    it('tier honor/glory ditolak tanpa memanggil jaringan', async () => {
      const f = vi.fn();
      vi.stubGlobal('fetch', f);
      await expect(fetchMlbbhubSnapshot(heroes, 'glory', 7)).rejects.toThrow(/tidak tersedia di MLBBHub/);
      expect(f).not.toHaveBeenCalled();
    });
    it('membawa sinergi dari snapshot sebelumnya dan menandainya', async () => {
      const many = Array.from({ length: 120 }, (_, i) => ({ id: i + 1, name: `H${i + 1}` }));
      const stats = {
        heroes: many.map((h) => ({ slug: slugify(h.name), winRate: 50, pickRate: 1, banRate: 1 })),
        rank: 'mythic',
        period: '7',
        available: true,
      };
      vi.stubGlobal('fetch', async (url) => ({
        ok: true,
        status: 200,
        json: async () => (String(url).includes('matchups=true') ? { matchups: { bestMatchups: [], worstMatchups: [] } } : stats),
      }));
      const prev = { synergy: { 1: { 2: 0.02 } } };
      const r = await fetchMlbbhubSnapshot(many, 'mythic', 7, { previous: prev, concurrency: 8 });
      expect(r.source).toBe('mlbbhub');
      expect(r.synergySource).toBe('carried');
      expect(r.synergy).toEqual(prev.synergy);
      expect(Object.keys(r.stats)).toHaveLength(120);
    });
  });
});
