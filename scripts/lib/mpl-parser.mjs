// Parser halaman turnamen MPL Liquipedia (template {{Match}} berisi {{Map}}).
// Parameter yang dipakai (diverifikasi dari wikitext MPL/Indonesia/Season 17/Regular Season):
//   Match: opponent1={{TeamOpponent|nama}}, opponent2, date, bestof, mapN={{Map ...}}
//   Map  : team1side/team2side (blue|red), length (mm:ss), winner (1|2), vod, finished=skip,
//          t1h1..t1h5 / t2h1..t2h5 = hero pick, t1b1..t1b5 / t2b1..t2b5 = hero ban.
// Urutan angka (h1..h5, b1..b5) adalah urutan penulisan di Liquipedia; BELUM terverifikasi sebagai urutan giliran draft.
import { findTemplates, parseTemplateAt, stripComments } from './wikitext.mjs';

const REGIONS = { Indonesia: 'ID', Philippines: 'PH', Malaysia: 'MY' };

/** "MPL/Indonesia/Season 17/Regular Season" -> { region:'ID', season:17, stage:'Regular Season' } */
export function parseTournamentTitle(title) {
  const m = title.match(/^MPL\/(Indonesia|Philippines|Malaysia)\/Season (\d+)(?:\/(.+))?$/);
  if (!m) return null;
  return { region: REGIONS[m[1]], regionName: m[1], season: Number(m[2]), stage: m[3] ?? 'Season' };
}

const SMALL_WORDS = new Set(['by', 'of', 'and', 'the']);
const ACRONYMS = new Set(['evos', 'onic', 'rrq', 'tnc', 'rsg', 'omg', 'nxl', 'id', 'ph', 'my']);
/** Liquipedia menulis nama tim huruf kecil di template; ubah ke tampilan yang wajar. */
const titleCase = (s) =>
  s
    .trim()
    .split(/\s+/)
    .map((w) => {
      const l = w.toLowerCase();
      if (ACRONYMS.has(l)) return l.toUpperCase();
      if (SMALL_WORDS.has(l)) return l;
      return l[0].toUpperCase() + l.slice(1);
    })
    .join(' ');

function teamName(opponent) {
  if (!opponent) return null;
  const t = opponent.startsWith('{{') ? parseTemplateAt(opponent, 0) : null;
  const raw = t ? (t.positional[0] ?? t.named.get('team') ?? '') : opponent;
  const clean = raw.replace(/\[\[|\]\]/g, '').trim();
  return clean ? titleCase(clean) : null;
}

const lengthToSec = (s) => {
  const m = String(s ?? '').match(/^(\d+):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Ambil t{team}{kind}{1..5} dari template Map. kind = 'h' (pick) / 'b' (ban). */
function heroList(map, team, kind) {
  const out = [];
  for (let i = 1; i <= 5; i++) {
    const v = (map.named.get(`t${team}${kind}${i}`) ?? '').trim();
    if (v) out.push({ slot: i, raw: v });
  }
  return out;
}

const normDate = (s) => {
  if (!s) return null;
  const d = new Date(`${s.replace(/\{\{.*?\}\}/g, '').replace(/\s*-\s*/, ' ')} UTC`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

/**
 * Parse satu halaman. Mengembalikan matches[] dengan key stabil (berbasis konten, bukan urutan di halaman).
 * Map yang `finished=skip` atau tanpa pick/winner dilewati.
 */
export function parseMplPage(wikitext, title) {
  const meta = parseTournamentTitle(title);
  if (!meta) throw new Error(`Judul bukan halaman turnamen MPL: ${title}`);
  const text = stripComments(wikitext);
  const seen = new Map();
  const matches = [];

  for (const m of findTemplates(text, 'Match')) {
    const t1 = teamName(m.named.get('opponent1'));
    const t2 = teamName(m.named.get('opponent2'));
    if (!t1 || !t2) continue;
    const date = normDate(m.named.get('date'));

    const games = [];
    for (let n = 1; n <= 9; n++) {
      const raw = m.named.get(`map${n}`);
      if (!raw || !raw.trimStart().startsWith('{{')) continue;
      const map = parseTemplateAt(raw, 0);
      if (!map || map.name.toLowerCase() !== 'map') continue;
      if ((map.named.get('finished') ?? '').toLowerCase() === 'skip') continue;
      const picks1 = heroList(map, 1, 'h');
      const picks2 = heroList(map, 2, 'h');
      const winner = Number(map.named.get('winner')) || null;
      if (!picks1.length && !picks2.length) continue;
      const side = (v) => (['blue', 'red'].includes((v ?? '').toLowerCase()) ? v.toLowerCase() : null);
      games.push({
        gameNo: n,
        side1: side(map.named.get('team1side')),
        side2: side(map.named.get('team2side')),
        winner: winner === 1 || winner === 2 ? winner : null,
        durationSec: lengthToSec(map.named.get('length')),
        vod: map.named.get('vod') || null,
        picks: { 1: picks1, 2: picks2 },
        bans: { 1: heroList(map, 1, 'b'), 2: heroList(map, 2, 'b') },
      });
    }
    if (!games.length) continue;

    const base = [title, date ?? 'tbd', t1, t2].join('|');
    const dup = (seen.get(base) ?? 0) + 1;
    seen.set(base, dup);
    const wins = (k) => games.filter((g) => g.winner === k).length;
    matches.push({
      key: dup === 1 ? base : `${base}|${dup}`,
      date,
      team1: t1,
      team2: t2,
      bestof: Number(m.named.get('bestof')) || null,
      score1: wins(1),
      score2: wins(2),
      games,
    });
  }
  return { ...meta, title, matches };
}
