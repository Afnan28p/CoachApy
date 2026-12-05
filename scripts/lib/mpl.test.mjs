import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findTemplates, parseTemplateAt, stripComments } from './wikitext.mjs';
import { parseMplPage, parseTournamentTitle } from './mpl-parser.mjs';
import { buildHeroIndex, resolveHero } from './heroes.mjs';
import { aggregate, listGames, openDb, reresolveHeroes, savePage, saveDraftSteps, storedRevision } from './pro-db.mjs';
import { LiquipediaClient, validateUserAgent } from './liquipedia.mjs';
import { RateLimiter } from './http.mjs';
import { aggregateTeams, canonicalTeam } from './pro-teams.mjs';
import { buildHeroLanes, laneCounts, slotAgreement } from './hero-lanes.mjs';

const wiki = readFileSync(new URL('./__fixtures__/mpl-sample.wiki', import.meta.url), 'utf8');
const TITLE = 'MPL/Indonesia/Season 17/Regular Season';
const names = [
  'Phoveus', 'Leomord', 'Yve', 'Claude', 'Gloo', 'Sora', 'Uranus', 'Valentina', 'Yi Sun-shin', 'Hylos',
  'Baxia', 'Guinevere', 'Marcel', 'Lapu-Lapu', 'Freya', 'Fanny', 'Zhuxin', 'Kalea', 'Khaleed', 'Harith',
  'Fredrinn', 'Lylia', 'Granger', 'Suyou', 'Zetian', 'Obsidia', 'Chip', 'Harley', 'Chou',
];
const heroes = names.map((name, i) => ({ id: i + 1, name }));
const index = buildHeroIndex(heroes);
const id = (n) => heroes.find((h) => h.name === n).id;

describe('wikitext', () => {
  it('membuang komentar', () => expect(stripComments('a<!-- x\ny -->b')).toBe('ab'));
  it('parse template bersarang, named & positional', () => {
    const t = parseTemplateAt('{{TeamOpponent|rrq hoshi|substitutes={{PlayerSubstitutions|{{Substitution|in=A|out=B}}}}}}', 0);
    expect(t.name).toBe('TeamOpponent');
    expect(t.positional).toEqual(['rrq hoshi']);
    expect(t.named.get('substitutes')).toContain('Substitution');
  });
  it('findTemplates tidak menangkap Matchlist saat mencari Match', () => {
    expect(findTemplates('{{Matchlist|a=1}}{{Match|b=2}}', 'Match')).toHaveLength(1);
  });
});

describe('parseMplPage', () => {
  const parsed = parseMplPage(wiki, TITLE);
  it('metadata turnamen dari judul', () => {
    expect(parseTournamentTitle(TITLE)).toMatchObject({ region: 'ID', season: 17, stage: 'Regular Season' });
    expect(parseTournamentTitle('MPL/Philippines/Season 9/Playoffs')).toMatchObject({ region: 'PH', season: 9 });
    expect(parseTournamentTitle('Portal:Heroes')).toBeNull();
    expect(() => parseMplPage('', 'Bukan MPL')).toThrow();
  });
  it('2 match, map finished=skip dilewati', () => {
    expect(parsed.matches).toHaveLength(2);
    expect(parsed.matches[0].games.map((g) => g.gameNo)).toEqual([1, 2]);
  });
  it('field match & game', () => {
    const m = parsed.matches[0];
    expect(m).toMatchObject({ team1: 'Bigetron by Vitality', team2: 'Alter Ego', date: '2026-03-27', bestof: 3, score1: 1, score2: 1 });
    const g = m.games[0];
    expect(g).toMatchObject({ side1: 'blue', side2: 'red', winner: 1, durationSec: 945 });
    expect(g.picks[1].map((p) => p.raw)).toEqual(['Phoveus', 'Leomord', 'Yve', 'Claude', 'Gloo']);
    expect(g.bans[2].map((p) => p.raw)).toEqual(['fanny', 'zhuxin', 'kalea', 'khaleed', 'harith']);
  });
  it('nama tim dengan substitusi bersarang & game tanpa ban', () => {
    const m = parsed.matches[1];
    expect(m.team2).toBe('RRQ Hoshi');
    expect(m.games[0].bans[1]).toEqual([]);
    expect(m.games[0].winner).toBe(2);
  });
  it('key stabil dan unik', () => {
    expect(new Set(parsed.matches.map((m) => m.key)).size).toBe(2);
    expect(parseMplPage(wiki, TITLE).matches[0].key).toBe(parsed.matches[0].key);
  });
});

describe('resolveHero', () => {
  it('nama, huruf kecil, tanda baca, alias singkatan', () => {
    expect(resolveHero('lapu-lapu', index)).toBe(id('Lapu-Lapu'));
    expect(resolveHero('YSS', index)).toBe(id('Yi Sun-shin'));
    expect(resolveHero('guin', index)).toBe(id('Guinevere'));
    expect(resolveHero('???', index)).toBeNull();
  });
});

describe('pro-db', () => {
  const parsed = parseMplPage(wiki, TITLE);
  const save = (db, p = parsed, revid = 1, idx = index) => savePage(db, p, { revid, revTimestamp: 't', heroIndex: idx });
  const counts = (db) =>
    ({ ...db.prepare('select (select count(*) from pro_matches) m,(select count(*) from pro_games) g,(select count(*) from pro_picks) p,(select count(*) from pro_bans) b').get() });

  it('upsert idempoten: dijalankan dua kali hasilnya sama', () => {
    const db = openDb(':memory:');
    save(db);
    const a = counts(db);
    save(db);
    expect(counts(db)).toEqual(a);
    expect(a).toEqual({ m: 2, g: 3, p: 30, b: 20 });
    expect(storedRevision(db, TITLE).revid).toBe(1);
  });
  it('agregat: pick, ban, menang, jumlah game dengan ban', () => {
    const db = openDb(':memory:');
    save(db);
    const e = aggregate(db).entries[0];
    expect(e).toMatchObject({ region: 'ID', season: 17, games: 3, gamesWithBans: 2 });
    // Phoveus: dipick tim1 di G1 (tim1 menang) dan tim2 di G2 (tim2 menang) -> 2 pick, 0 ban, 2 menang
    expect(e.h[id('Phoveus')]).toEqual([2, 0, 2]);
    expect(e.h[id('Freya')][1]).toBe(2); // diban di G1 dan G2
  });
  it('match yang hilang dari halaman ikut terhapus; revisi diperbarui', () => {
    const db = openDb(':memory:');
    save(db);
    save(db, { ...parsed, matches: [parsed.matches[0]] }, 2);
    expect(counts(db).m).toBe(1);
    expect(storedRevision(db, TITLE).revid).toBe(2);
  });
  it('hero tak dikenal disimpan sebagai NULL lalu dipulihkan setelah katalog/alias diperbarui', () => {
    const db = openDb(':memory:');
    save(db, parsed, 1, buildHeroIndex(heroes.filter((h) => h.name !== 'Gloo')));
    expect(db.prepare('select count(*) n from pro_picks where hero_id is null').get().n).toBe(1);
    expect(reresolveHeroes(db, index)).toBe(1);
    expect(db.prepare('select count(*) n from pro_picks where hero_id is null').get().n).toBe(0);
  });
  it('urutan draft: tervalidasi, upsert, dan atomik saat gagal', () => {
    const db = openDb(':memory:');
    save(db);
    const gid = listGames(db, { region: 'ID' }).find((g) => g.game_no === 1 && g.team1 === 'Bigetron by Vitality').id;
    const ok = [
      { team: 1, action: 'ban', hero: 'baxia' },
      { team: 2, action: 'ban', hero: 'fanny' },
      { team: 1, action: 'pick', hero: 'Phoveus' },
    ];
    expect(saveDraftSteps(db, gid, ok, index)).toBe(3);
    expect(saveDraftSteps(db, gid, ok, index)).toBe(3);
    expect(db.prepare('select count(*) n from pro_draft_steps').get().n).toBe(3);
    expect(() => saveDraftSteps(db, gid, [{ team: 1, action: 'pick', hero: 'Freya' }], index)).toThrow(/tidak cocok/);
    expect(() => saveDraftSteps(db, gid, [{ team: 1, action: 'pick', hero: 'xx' }], index)).toThrow(/tidak dikenal/);
    expect(() => saveDraftSteps(db, 9999, ok, index)).toThrow(/tidak ada/);
    expect(db.prepare('select count(*) n from pro_draft_steps').get().n).toBe(3);
  });
});

describe('agregat per tim', () => {
  it('rekor, sisi, pick, dan arah ban', () => {
    const db = openDb(':memory:');
    savePage(db, parseMplPage(wiki, TITLE), { revid: 1, revTimestamp: 't', heroIndex: index });
    const teams = aggregateTeams(db);
    const btr = teams.find((t) => t.team === 'Bigetron by Vitality');
    expect(btr).toMatchObject({ region: 'ID', season: 17, games: 2, wins: 1, blue: [2, 1], red: [0, 0], lastDate: '2026-03-27' });
    expect(btr.picks[id('Phoveus')]).toEqual([1, 1]); // G1 menang
    expect(btr.picks[id('Sora')]).toEqual([1, 0]); // G2 kalah
    expect(btr.bans[id('Freya')]).toBe(2); // t1b = ban buatan tim 1
    expect(btr.bannedBy[id('Fanny')]).toBe(2); // t2b = ban lawan
    const rrq = teams.find((t) => t.team === 'RRQ Hoshi');
    expect(rrq).toMatchObject({ games: 1, wins: 1, blue: [1, 1] });
  });
  it('nama berbeda untuk tim yang sama digabung', () => {
    expect(canonicalTeam('ONIC Philippines')).toBe('ONIC PH');
    expect(canonicalTeam('Aurora Gaming PH')).toBe('Aurora PH');
    expect(canonicalTeam('RRQ Hoshi')).toBe('RRQ Hoshi');
  });
});

describe('lane dari urutan slot MPL', () => {
  it('slot 1-5 menjadi EXP, Jungle, Mid, Gold, Roam', () => {
    const c = laneCounts([
      { hero_id: 7, slot: 5, n: 27 },
      { hero_id: 7, slot: 1, n: 9 },
      { hero_id: 7, slot: 4, n: 4 },
      { hero_id: 8, slot: 9, n: 3 },
    ]);
    expect(c).toEqual({ 7: { roam: 27, exp: 9, gold: 4 } });
  });
  it('kecocokan dengan lane resmi dihitung', () => {
    const rows = [
      { hero_id: 1, slot: 1, n: 9 },
      { hero_id: 1, slot: 5, n: 1 },
    ];
    expect(slotAgreement(rows, [{ id: 1, lanes: ['exp'] }])).toBe(0.9);
  });
  it('dari database: pick fixture terbaca per lane', () => {
    const db = openDb(':memory:');
    savePage(db, parseMplPage(wiki, TITLE), { revid: 1, revTimestamp: 't', heroIndex: index });
    const r = buildHeroLanes(db, heroes.map((h) => ({ ...h, lanes: [] })));
    expect(r.pro[id('Gloo')]).toEqual({ roam: 1 });
    expect(r.seasons).toEqual([{ region: 'ID', season: 17 }]);
  });
});

describe('Liquipedia client', () => {
  it('User-Agent wajib berisi kontak dan bukan placeholder', () => {
    expect(() => validateUserAgent(undefined)).toThrow(/LIQUIPEDIA_USER_AGENT/);
    expect(() => validateUserAgent('Mozilla/5.0')).toThrow();
    expect(() => validateUserAgent('MLBBDraftAssistant/1.0 (email-saya@contoh.com)')).toThrow(/contoh/);
    expect(validateUserAgent('MLBBDraftAssistant/1.0 (admin@situs.id)')).toContain('MLBBDraftAssistant');
  });
  it('RateLimiter menjaga jeda minimum antar panggilan (parse: 30 detik)', async () => {
    let t = 0;
    const waits = [];
    const lim = new RateLimiter(2000, () => t, async (ms) => {
      waits.push(ms);
      t += ms;
    });
    await lim.schedule(async () => 1); // panggilan pertama: last=0 dan t=0 -> menunggu 2000 (aman)
    await lim.schedule(async () => 2);
    await lim.schedule(async () => 3, 30000);
    expect(waits).toEqual([2000, 2000, 30000]);
  });
  it('mengirim User-Agent + gzip, memecah revisi per 50 judul, memakai action=query', async () => {
    const urls = [];
    const headers = [];
    const fetchImpl = async (url, opt) => {
      urls.push(String(url));
      headers.push(opt.headers);
      const titles = new URL(url).searchParams.get('titles').split('|');
      return { ok: true, status: 200, json: async () => ({ query: { pages: titles.map((t, i) => ({ title: t, revisions: [{ revid: i + 1, timestamp: 'x' }] })) } }) };
    };
    const c = new LiquipediaClient({ userAgent: 'MLBBDraftAssistant/1.0 (admin@situs.id)', fetchImpl, limiter: new RateLimiter(0) });
    const titles = Array.from({ length: 120 }, (_, i) => `MPL/Indonesia/Season ${i}/Regular Season`);
    const r = await c.revisions(titles);
    expect(r.size).toBe(120);
    expect(urls).toHaveLength(3);
    expect(headers[0]['User-Agent']).toContain('admin@situs.id');
    expect(headers[0]['Accept-Encoding']).toBe('gzip');
    expect(urls.every((u) => u.includes('action=query') && !u.includes('action=parse'))).toBe(true);
  });
  it('interval di bawah 2 detik dinaikkan ke 2 detik', () => {
    const c = new LiquipediaClient({ userAgent: 'MLBBDraftAssistant/1.0 (admin@situs.id)', minIntervalMs: 100 });
    expect(c.limiter.minIntervalMs).toBe(2000);
  });
});
