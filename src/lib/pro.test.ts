import { describe, expect, it } from 'vitest';
import { aggregatePro, banDataNote, selectEntries } from './pro';
import type { ProFile } from '../types';

const file: ProFile = {
  generatedAt: 'x',
  attribution: 'a',
  license: 'l',
  draftStepGames: 0,
  pages: [
    { title: 'MPL/Indonesia/Season 17/Regular Season', region: 'ID', season: 17, stage: 'Regular Season' },
    { title: 'MPL/Indonesia/Season 18/Regular Season', region: 'ID', season: 18, stage: 'Regular Season' },
    { title: 'MPL/Philippines/Season 18/Regular Season', region: 'PH', season: 18, stage: 'Regular Season' },
  ],
  entries: [
    { region: 'ID', season: 17, games: 100, gamesWithBans: 0, lastDate: null, h: { '1': [50, 0, 30] } },
    { region: 'ID', season: 18, games: 100, gamesWithBans: 100, lastDate: null, h: { '1': [20, 60, 15], '2': [10, 5, 4] } },
    { region: 'PH', season: 18, games: 50, gamesWithBans: 50, lastDate: null, h: { '1': [10, 20, 5] } },
  ],
};

describe('selectEntries', () => {
  it('latest = musim terbaru per region', () => {
    expect(selectEntries(file, 'all', 'latest').map((e) => `${e.region}${e.season}`)).toEqual(['ID18', 'PH18']);
  });
  it('filter region dan musim tertentu', () => {
    expect(selectEntries(file, 'ID', 17)).toHaveLength(1);
    expect(selectEntries(file, 'ID', 'all')).toHaveLength(2);
    expect(selectEntries(file, 'MY', 'all')).toHaveLength(0);
  });
});

describe('aggregatePro', () => {
  it('pick rate = pick/game, ban rate = ban/game ber-data-ban, win rate memakai prior', () => {
    const a = aggregatePro(file, 'ID', 'all');
    expect(a.games).toBe(200);
    expect(a.gamesWithBans).toBe(100);
    const [pick, ban, win] = a.stats['1'];
    expect(pick).toBeCloseTo(70 / 200);
    expect(ban).toBeCloseTo(60 / 100); // 17 tanpa data ban tidak menurunkan ban rate
    expect(win).toBeCloseTo((45 + 2.5) / (70 + 5));
  });
  it('contest rate (pick + ban) bisa melewati ambang 40%', () => {
    const [p, b] = aggregatePro(file, 'ID', 18).stats['1'];
    expect(p + b).toBeGreaterThanOrEqual(0.4);
  });
  it('mengumpulkan judul halaman sumber untuk atribusi', () => {
    expect(aggregatePro(file, 'all', 'latest').pageTitles).toEqual([
      'MPL/Indonesia/Season 18/Regular Season',
      'MPL/Philippines/Season 18/Regular Season',
    ]);
  });
});

describe('banDataNote', () => {
  it('label "tanpa data ban" hanya muncul bila data ban memang belum ada', () => {
    expect(banDataNote({ games: 100, gamesWithBans: 0 })).toMatch(/Tanpa data ban/);
    expect(banDataNote({ games: 100, gamesWithBans: 100 })).toBeNull();
    expect(banDataNote({ games: 100, gamesWithBans: 40 })).toMatch(/40 dari 100/);
  });
});
