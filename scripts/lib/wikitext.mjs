// Parser wikitext minimal: komentar, template bersarang ({{...}}), dan parameter bernama/posisi.

export const stripComments = (text) => text.replace(/<!--[\s\S]*?-->/g, '');

/** Cari akhir template yang dimulai di `start` (menunjuk "{{"); kembalikan indeks setelah "}}". */
function findTemplateEnd(text, start) {
  let depth = 0;
  for (let i = start; i < text.length - 1; i++) {
    const two = text[i] + text[i + 1];
    if (two === '{{') {
      depth++;
      i++;
    } else if (two === '}}') {
      depth--;
      i++;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/** Pecah isi template pada "|" tingkat teratas (abaikan "|" di dalam {{ }} dan [[ ]]). */
function splitTopLevel(body) {
  const parts = [];
  let depthT = 0;
  let depthL = 0;
  let cur = '';
  for (let i = 0; i < body.length; i++) {
    const two = body[i] + (body[i + 1] ?? '');
    if (two === '{{') (depthT++, (cur += two), i++);
    else if (two === '}}') (depthT--, (cur += two), i++);
    else if (two === '[[') (depthL++, (cur += two), i++);
    else if (two === ']]') (depthL--, (cur += two), i++);
    else if (body[i] === '|' && depthT === 0 && depthL === 0) {
      parts.push(cur);
      cur = '';
    } else cur += body[i];
  }
  parts.push(cur);
  return parts;
}

/** Parse template yang dimulai di `start`. Mengembalikan { name, named: Map, positional: [], end }. */
export function parseTemplateAt(text, start) {
  const end = findTemplateEnd(text, start);
  if (end < 0) return null;
  const inner = text.slice(start + 2, end - 2);
  const [head, ...rest] = splitTopLevel(inner);
  const named = new Map();
  const positional = [];
  for (const p of rest) {
    const m = p.match(/^\s*([A-Za-z0-9_ -]+?)\s*=([\s\S]*)$/);
    if (m && !p.trimStart().startsWith('{{')) named.set(m[1].trim().toLowerCase(), m[2].trim());
    else positional.push(p.trim());
  }
  return { name: head.trim(), named, positional, end };
}

/** Semua template bernama `name` (tepat, tanpa peduli huruf besar/kecil) pada teks. */
export function findTemplates(text, name) {
  const out = [];
  const re = /\{\{\s*([A-Za-z0-9_ /-]+?)\s*(?=[|}\n])/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1].toLowerCase() !== name.toLowerCase()) continue;
    const t = parseTemplateAt(text, m.index);
    if (t) {
      out.push(t);
      re.lastIndex = t.end;
    }
  }
  return out;
}
