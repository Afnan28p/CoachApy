import { describe, expect, it } from 'vitest';
import { buildIcs, foldLine } from './ics';
import { kdaOf, playerSummary } from './playerStats';
import {
  addMember,
  addTeam,
  calendarCells,
  emptyState,
  exportTeam,
  importTeam,
  isValidTeam,
  localDate,
  newEvent,
  newScrim,
  removeEvent,
  removeMember,
  upgradeTeam,
  upsertEvent,
  upsertScrim,
} from './workspace';

const team = () => addMember(addTeam(emptyState(), 'A').teams[0], 'Rio', 'player');

describe('tanggal dan kalender', () => {
  it('tanggal lokal, bukan UTC', () => {
    expect(localDate(new Date(2026, 10, 4, 6, 0))).toBe('2026-11-04');
    expect(localDate(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01');
  });
  it('November 2026 mulai Minggu: 6 sel kosong, minggu mulai Senin', () => {
    const c = calendarCells(2026, 10);
    expect(c.slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(c[6]).toBe('2026-11-01');
    expect(c.at(-1)).toBe('2026-11-30');
  });
  it('tahun kabisat', () => expect(calendarCells(2028, 1).at(-1)).toBe('2028-02-29'));
});

describe('berkas kalender', () => {
  const fixed = new Date(Date.UTC(2026, 10, 4, 1, 2, 3));
  const ev = newEvent('Scrim, vs; RRQ', '2026-11-30', '23:00', 'scrim');
  it('bentuk dasar, CRLF, alarm, dan pelolosan karakter', () => {
    const t = buildIcs('Kampus', [ev], fixed);
    expect(t.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(t.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(t).toContain('DTSTAMP:20261104T010203Z');
    expect(t).toContain('DTSTART:20261130T230000');
    expect(t).toContain('TRIGGER:-PT1H');
    expect(t).toContain('SUMMARY:Scrim: Scrim\\, vs\\; RRQ');
  });
  it('durasi melewati tengah malam pindah tanggal', () => {
    expect(buildIcs('K', [ev], fixed)).toContain('DTEND:20261201T010000');
  });
  it('agenda tanpa jam menjadi sepanjang hari', () => {
    const t = buildIcs('K', [newEvent('Turnamen', '2026-12-31', '', 'turnamen')], fixed);
    expect(t).toContain('DTSTART;VALUE=DATE:20261231');
    expect(t).toContain('DTEND;VALUE=DATE:20270101');
  });
  it('baris panjang dilipat di bawah 75 oktet, termasuk karakter multi-byte', () => {
    const folded = foldLine(`SUMMARY:${'é'.repeat(100)}`);
    const enc = new TextEncoder();
    expect(folded.split('\r\n').every((l) => enc.encode(l).length <= 75)).toBe(true);
    expect(folded.replace(/\r\n /g, '')).toBe(`SUMMARY:${'é'.repeat(100)}`);
  });
});

describe('statistik pemain', () => {
  const build = () => {
    let t = team();
    const id = t.members[0].id;
    t = upsertScrim(t, { ...newScrim('B', '2026-11-05'), result: 'loss', playerStats: { [id]: { hero: 2, k: 1, d: 0, a: 1 } } });
    t = upsertScrim(t, { ...newScrim('A', '2026-11-01'), result: 'win', playerStats: { [id]: { hero: 1, k: 6, d: 2, a: 8 } } });
    t = upsertScrim(t, { ...newScrim('C', '2026-11-06'), result: 'win', playerStats: { [id]: { hero: 1, k: 3, d: 3, a: 3 } } });
    t = upsertScrim(t, newScrim('Tanpa data', '2026-11-07'));
    return { t, id };
  };
  it('KDA: death nol dihitung satu', () => {
    expect(kdaOf(3, 0, 2)).toBe(5);
    expect(kdaOf(6, 2, 8)).toBe(7);
  });
  it('rekap hanya dari scrim yang diisi, tren urut tanggal', () => {
    const { t, id } = build();
    const s = playerSummary(t, id);
    expect(s.scrims).toBe(3);
    expect([s.wins, s.losses, s.draws]).toEqual([2, 1, 0]);
    expect(s.trend.map((p) => p.opponent)).toEqual(['A', 'B', 'C']);
    expect(s.avg.k).toBeCloseTo(10 / 3);
    expect(s.kda).toBeCloseTo((10 + 12) / 5);
    expect(s.heroes[0]).toEqual({ hero: 1, scrims: 2, wins: 2 });
  });
  it('pemain tanpa data', () => {
    const s = playerSummary(team(), 'x');
    expect(s.scrims).toBe(0);
    expect(s.kda).toBeNull();
  });
  it('menghapus anggota membersihkan statistiknya', () => {
    const { t, id } = build();
    expect(removeMember(t, id).scrims.every((s) => !s.playerStats[id])).toBe(true);
  });
});

describe('data tim', () => {
  it('agenda bisa ditambah dan dihapus; ikut cadangan', () => {
    const e = newEvent('Review', '2026-11-10', '20:00', 'review');
    const t = upsertEvent(team(), e);
    expect(importTeam(emptyState(), exportTeam(t)).teams[0].events[0].title).toBe('Review');
    expect(removeEvent(t, e.id).events).toEqual([]);
  });
  it('tim Fase 3 tanpa jadwal dan statistik tetap terbaca', () => {
    const { events: _e, ...old } = upsertScrim(team(), newScrim('RRQ', '2026-11-04'));
    const oldScrims = old.scrims.map(({ playerStats: _p, ...s }) => s);
    const upgraded = upgradeTeam({ ...old, scrims: oldScrims });
    expect(isValidTeam(upgraded)).toBe(true);
  });
  it('menolak agenda dan K/D/A rusak dari berkas impor', () => {
    const t = team();
    expect(isValidTeam({ ...t, events: [{ ...newEvent('x', '2026-11-10', '20:00', 'scrim'), date: 'besok' }] })).toBe(false);
    const bad = { ...newScrim('x', '2026-11-04'), playerStats: { a: { k: -1, d: 0, a: 0 } } };
    expect(isValidTeam({ ...t, scrims: [bad] })).toBe(false);
  });
});
