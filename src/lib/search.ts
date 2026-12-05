import type { Hero } from '../types';

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function subsequenceGap(text: string, q: string): number | null {
  let ti = 0;
  let gap = 0;
  for (const ch of q) {
    const found = text.indexOf(ch, ti);
    if (found < 0) return null;
    gap += found - ti;
    ti = found + 1;
  }
  return gap;
}

/** Pencarian fuzzy: awalan > mengandung > urutan huruf (mis. "ykn" -> "Yi Sun-shin"). */
export function searchHeroes(heroes: Hero[], query: string): Hero[] {
  const q = clean(query);
  const byName = (a: Hero, b: Hero) => a.name.localeCompare(b.name);
  if (!q) return [...heroes].sort(byName);
  const scored: { h: Hero; s: number }[] = [];
  for (const h of heroes) {
    const t = clean(h.name);
    let s: number | null = null;
    if (t.startsWith(q)) s = 0;
    else if (t.includes(q)) s = 1 + t.indexOf(q) / 100;
    else {
      const g = subsequenceGap(t, q);
      if (g !== null && q.length >= 2) s = 2 + g / 100;
    }
    if (s !== null) scored.push({ h, s });
  }
  return scored.sort((a, b) => a.s - b.s || byName(a.h, b.h)).map((x) => x.h);
}
