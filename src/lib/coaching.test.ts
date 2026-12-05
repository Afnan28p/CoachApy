import { describe, expect, it } from 'vitest';
import {
  addDrawing,
  addToken,
  commit,
  heroBlockReason,
  historyOf,
  MAP_VERSION,
  MAP_W,
  MAP_H,
  insertFrameAfter,
  interpolate,
  isValidBoard,
  migrateBoard,
  moveFrame,
  moveToken,
  newBoard,
  oldToPhoto,
  redo,
  removeFrame,
  removeToken,
  spawnPoint,
  undo,
} from './board';
import type { Board } from './board';
import {
  addMember,
  addTeam,
  emptyState,
  exportTeam,
  importTeam,
  newPlan,
  removeBoard,
  removeTeam,
  upsertBoard,
  upsertPlan,
} from './workspace';
import { decodeShare, encodeShare } from './share';

const hero = (heroId: number, team: 'blue' | 'red' = 'blue') => ({ kind: 'hero' as const, team, heroId, label: `H${heroId}` });

describe('papan', () => {
  it('token baru ada di semua frame, frame baru menyalin posisi tetapi bukan coretan', () => {
    let b = insertFrameAfter(newBoard('Rotasi'), 0);
    b = addToken(b, hero(1));
    const id = b.tokens[0].id;
    expect(b.frames[0].positions[id]).toEqual(b.frames[1].positions[id]);
    b = addDrawing(b, 1, { id: 'd', type: 'circle', color: '#fff', center: { x: 1, y: 1 }, radius: 5 });
    b = insertFrameAfter(b, 1);
    expect(b.frames[2].positions[id]).toEqual(b.frames[1].positions[id]);
    expect(b.frames[2].drawings).toEqual([]);
  });
  it('memindahkan token hanya mengubah frame itu dan tetap di dalam peta', () => {
    let b = insertFrameAfter(addToken(newBoard('x'), hero(1)), 0);
    const id = b.tokens[0].id;
    const before = b.frames[0].positions[id];
    b = moveToken(b, 1, id, { x: 5000, y: -20 });
    expect(b.frames[1].positions[id]).toEqual({ x: 2000, y: 0 });
    expect(b.frames[0].positions[id]).toEqual(before);
  });
  it('menolak hero kembar dan tim keenam', () => {
    let b = newBoard('x');
    for (let i = 1; i <= 5; i++) b = addToken(b, hero(i));
    expect(heroBlockReason(b, 'blue', 6)).toMatch(/5 hero/);
    expect(heroBlockReason(b, 'red', 1)).toMatch(/sudah ada/);
    expect(heroBlockReason(b, 'red', 6)).toBeNull();
  });
  it('titik awal 5 hero tidak bertumpuk', () => {
    expect(new Set([0, 1, 2, 3, 4].map((i) => JSON.stringify(spawnPoint('blue', i)))).size).toBe(5);
  });
  it('menghapus token membersihkan semua frame', () => {
    let b = insertFrameAfter(addToken(newBoard('x'), hero(1)), 0);
    b = removeToken(b, b.tokens[0].id);
    expect(b.tokens).toEqual([]);
    expect(b.frames.every((f) => Object.keys(f.positions).length === 0)).toBe(true);
  });
  it('frame terakhir tidak bisa dihapus; urutan frame bisa ditukar', () => {
    const one = newBoard('x');
    expect(removeFrame(one, 0)).toBe(one);
    const two = insertFrameAfter(one, 0);
    const swapped = moveFrame(two, 0, 1);
    expect(swapped.frames[0].id).toBe(two.frames[1].id);
    expect(moveFrame(two, 0, -1)).toBe(two);
  });
  it('interpolasi: ujung tepat, tengah di antara', () => {
    let b = insertFrameAfter(addToken(newBoard('x'), hero(1)), 0);
    const id = b.tokens[0].id;
    b = moveToken(moveToken(b, 0, id, { x: 0, y: 0 }), 1, id, { x: 100, y: 200 });
    expect(interpolate(b.frames[0], b.frames[1], 0)[id]).toEqual({ x: 0, y: 0 });
    expect(interpolate(b.frames[0], b.frames[1], 1)[id]).toEqual({ x: 100, y: 200 });
    expect(interpolate(b.frames[0], b.frames[1], 0.5)[id]).toEqual({ x: 50, y: 100 });
  });
  it('undo dan redo', () => {
    let h = historyOf(1);
    h = commit(commit(h, 2), 3);
    h = undo(undo(h));
    expect(h.present).toBe(1);
    h = redo(h);
    expect(h.present).toBe(2);
    h = commit(h, 9);
    expect(h.future).toEqual([]);
    expect(undo(historyOf(1)).present).toBe(1);
  });
});

describe('kanvas foto', () => {
  const old = (): Board => {
    const b = addToken(newBoard('Lama'), hero(1));
    const id = b.tokens[0].id;
    const f = { ...b.frames[0], positions: { [id]: { x: 1000, y: 1000 } }, drawings: [{ id: 'd', type: 'circle' as const, color: '#fff', center: { x: 500, y: 500 }, radius: 100 }] };
    const { mapVersion: _v, ...rest } = { ...b, frames: [f] };
    return rest;
  };
  it('sudut lapangan lama jatuh di sudut yang sama pada foto', () => {
    expect(oldToPhoto({ x: 0, y: 0 })).toEqual({ x: 219, y: 172 });
    expect(oldToPhoto({ x: 1000, y: 1000 })).toEqual({ x: 1924, y: 1094 });
  });
  it('papan lama dikonversi sekali saja', () => {
    const m = migrateBoard(old());
    const id = m.tokens[0].id;
    expect(m.mapVersion).toBe(MAP_VERSION);
    expect(m.frames[0].positions[id]).toEqual({ x: 1924, y: 1094 });
    expect(migrateBoard(m)).toBe(m);
    expect(isValidBoard(m)).toBe(true);
    const c = m.frames[0].drawings[0];
    expect(c.type === 'circle' && c.radius).toBeGreaterThan(100);
  });
  it('papan foto pertama pindah ke foto sekarang pada titik lapangan yang sama', () => {
    const b = addToken(newBoard('Foto 1'), hero(1));
    const id = b.tokens[0].id;
    const v2 = { ...b, mapVersion: 2, frames: [{ ...b.frames[0], positions: { [id]: { x: 660, y: 82 } } }] };
    const m = migrateBoard(v2);
    expect(m.mapVersion).toBe(MAP_VERSION);
    expect(Math.abs(m.frames[0].positions[id].x - 219)).toBeLessThanOrEqual(1);
    expect(Math.abs(m.frames[0].positions[id].y - 172)).toBeLessThanOrEqual(1);
  });
  it('papan baru tidak dikonversi; data rusak tidak membuat error', () => {
    const b = newBoard('x');
    expect(migrateBoard(b)).toBe(b);
    expect(migrateBoard(null)).toBeNull();
  });
  it('titik awal token ada di dalam peta', () => {
    for (const t of ['blue', 'red', 'neutral'] as const) {
      for (let i = 0; i < 6; i++) {
        const p = spawnPoint(t, i);
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(MAP_W);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(MAP_H);
      }
    }
  });
  it('link lama tetap terbuka dan dikonversi', async () => {
    const p = await decodeShare(await encodeShare({ kind: 'board', board: old() }));
    expect(p?.kind === 'board' && p.board.mapVersion).toBe(MAP_VERSION);
  });
});

describe('validasi data dari luar', () => {
  const good = addToken(newBoard('x'), hero(1));
  it('papan normal lolos', () => expect(isValidBoard(good)).toBe(true));
  it('menolak bentuk yang rusak', () => {
    expect(isValidBoard(null)).toBe(false);
    expect(isValidBoard({ ...good, frames: [] })).toBe(false);
    expect(isValidBoard({ ...good, tokens: [{ id: 'a', kind: 'bom', team: 'blue', label: 'x' }] })).toBe(false);
    const bad = { ...good.frames[0], positions: { a: { x: 'satu', y: 2 } } };
    expect(isValidBoard({ ...good, frames: [bad] })).toBe(false);
    const draw = { ...good.frames[0], drawings: [{ id: 'd', color: '#fff', type: 'script' }] };
    expect(isValidBoard({ ...good, frames: [draw] })).toBe(false);
  });
});

describe('workspace', () => {
  it('tim baru menjadi aktif; menghapus tim aktif berpindah ke tim lain', () => {
    let s = addTeam(addTeam(emptyState(), 'A'), 'B');
    expect(s.activeTeamId).toBe(s.teams[1].id);
    s = removeTeam(s, s.teams[1].id);
    expect(s.activeTeamId).toBe(s.teams[0].id);
    expect(removeTeam(s, s.teams[0].id)).toEqual({ teams: [], activeTeamId: null });
  });
  it('menghapus papan melepasnya dari draft plan', () => {
    const b = newBoard('x');
    let t = upsertBoard(addTeam(emptyState(), 'A').teams[0], b);
    t = upsertPlan(t, { ...newPlan('RRQ'), boardIds: [b.id] });
    t = removeBoard(t, b.id);
    expect(t.boards).toEqual([]);
    expect(t.plans[0].boardIds).toEqual([]);
  });
  it('ekspor lalu impor menghasilkan tim baru tanpa menimpa yang lama', () => {
    const s = addTeam(emptyState(), 'A');
    const t = upsertPlan(addMember(s.teams[0], 'Coach', 'head-coach'), newPlan('RRQ'));
    const next = importTeam(s, exportTeam(t));
    expect(next.teams).toHaveLength(2);
    expect(next.teams[1].id).not.toBe(t.id);
    expect(next.teams[1].plans[0].opponent).toBe('RRQ');
    expect(next.activeTeamId).toBe(next.teams[1].id);
  });
  it('impor menolak berkas asing', () => {
    expect(() => importTeam(emptyState(), 'bukan json')).toThrow(/JSON/);
    expect(() => importTeam(emptyState(), '{"format":"lain"}')).toThrow(/cadangan/);
    expect(() => importTeam(emptyState(), '{"format":"coach-apy-team","team":{"id":"a"}}')).toThrow(/cadangan/);
  });
});

describe('link hanya-lihat', () => {
  const tenFrames = (): Board => {
    let b = newBoard('Setup Turtle');
    for (let i = 1; i <= 10; i++) b = addToken(b, hero(i, i <= 5 ? 'blue' : 'red'));
    for (let i = 0; i < 9; i++) b = moveToken(insertFrameAfter(b, i), i + 1, b.tokens[0].id, { x: i * 50, y: i * 40 });
    return b;
  };
  it('papan kembali utuh setelah dikodekan', async () => {
    const b = tenFrames();
    const back = await decodeShare(await encodeShare({ kind: 'board', board: b }));
    expect(back).toEqual({ kind: 'board', board: b });
  });
  it('papan 10 frame menghasilkan kode yang masuk akal panjangnya', async () => {
    expect((await encodeShare({ kind: 'board', board: tenFrames() })).length).toBeLessThan(8000);
  });
  it('kode rusak atau isi tidak valid menjadi null, bukan error', async () => {
    expect(await decodeShare('bukan-kode')).toBeNull();
    const code = await encodeShare({ kind: 'board', board: { ...newBoard('x'), frames: [] } });
    expect(await decodeShare(code)).toBeNull();
  });
});
