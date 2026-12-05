// Pemetaan nama hero Liquipedia (bebas format: "YSS", "lapu-lapu") ke ID hero Rone.
export const norm = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');

/** Alias yang sering dipakai Liquipedia. Kunci sudah dinormalisasi (huruf kecil, tanpa tanda baca). */
export const ALIASES = {
  yss: 'yisunshin',
  yisun: 'yisunshin',
  popol: 'popolandkupa',
  kupa: 'popolandkupa',
  popolkupa: 'popolandkupa',
  popolkupaa: 'popolandkupa',
  changee: 'change',
  chang: 'change',
  dyrr: 'dyrroth',
  lapu: 'lapulapu',
  wan: 'wanwan',
  // singkatan yang ditemukan di halaman MPL (Season 17)
  arlot: 'arlott',
  guin: 'guinevere',
  phove: 'phoveus',
  leo: 'leomord',
  valen: 'valentina',
  fred: 'fredrinn',
  gatot: 'gatotkaca',
  luo: 'luoyi',
  // singkatan yang ditemukan di halaman MPL Season 18 (ID/PH/MY)
  paq: 'paquito',
  esme: 'esmeralda',
  rafa: 'rafaela',
  melis: 'melissa',
  mino: 'minotaur',
  mathil: 'mathilda',
  yz: 'yuzhong',
  dyr: 'dyrroth',
  nova: 'novaria',
  khu: 'khufra',
  haya: 'hayabusa',
  ceci: 'cecilion',
  xb: 'xborg',
  bene: 'benedetta',
  bea: 'beatrix',
  lance: 'lancelot',
  // singkatan baru di halaman MPL Season 17-18 (Desember 2026)
  pove: 'phoveus',
  paqu: 'paquito',
  obsi: 'obsidia',
  zx: 'zhuxin', // 3x di slot Mid; Zhuxin tidak dipick/diban di game itu
  val: 'valentina', // satu ban; Valir diban terpisah di game yang sama
};

export function buildHeroIndex(heroes) {
  const idx = new Map();
  for (const h of heroes) idx.set(norm(h.name), h.id);
  return idx;
}

/** Kembalikan ID hero atau null jika tidak dikenal. */
export function resolveHero(raw, index) {
  const k = norm(raw);
  if (index.has(k)) return index.get(k);
  const a = ALIASES[k];
  if (a && index.has(a)) return index.get(a);
  return null;
}
