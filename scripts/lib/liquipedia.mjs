// Klien API MediaWiki Liquipedia dengan kepatuhan aturan API:
//  - maks 1 request / 2 detik (action=parse: 1 / 30 detik; sengaja tidak dipakai, kita ambil wikitext lewat action=query)
//  - User-Agent khusus berisi nama proyek + kontak (WAJIB lewat LIQUIPEDIA_USER_AGENT, tidak ada nilai bawaan)
//  - Accept-Encoding: gzip
import { RateLimiter, sleep } from './http.mjs';

export const DEFAULT_API = 'https://liquipedia.net/mobilelegends/api.php';
export const MIN_INTERVAL_MS = 2000;
export const PARSE_INTERVAL_MS = 30000;

/** UA harus berbentuk "Nama/versi (kontak)" dan bukan placeholder. */
export function validateUserAgent(ua) {
  if (!ua || !/^\S+\/\S+\s+\(.+\)$/.test(ua.trim())) {
    throw new Error(
      'LIQUIPEDIA_USER_AGENT belum diset dengan benar. Contoh: "MLBBDraftAssistant/1.0 (kontak-kamu@domain.com)". ' +
        'Liquipedia mewajibkan User-Agent yang menyebut proyek dan kontak.',
    );
  }
  if (/contoh\.com|example\.(com|org)|email-saya/i.test(ua)) {
    throw new Error('LIQUIPEDIA_USER_AGENT masih berisi kontak contoh; isi dengan kontak yang sebenarnya.');
  }
  return ua.trim();
}

export class LiquipediaClient {
  constructor({ apiUrl = DEFAULT_API, userAgent, minIntervalMs = MIN_INTERVAL_MS, fetchImpl = fetch, limiter, retries = 3 } = {}) {
    this.apiUrl = apiUrl;
    this.userAgent = validateUserAgent(userAgent);
    // Selang di bawah 2 detik ditolak: aturan Liquipedia.
    this.limiter = limiter ?? new RateLimiter(Math.max(minIntervalMs, MIN_INTERVAL_MS));
    this.fetchImpl = fetchImpl;
    this.retries = retries;
    this.requests = 0;
  }

  async #call(params, { parse = false } = {}) {
    const url = `${this.apiUrl}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
    let lastErr;
    for (let i = 0; i <= this.retries; i++) {
      try {
        const res = await this.limiter.schedule(async () => {
          this.requests++;
          return this.fetchImpl(url, {
            headers: { 'User-Agent': this.userAgent, 'Accept-Encoding': 'gzip' },
            signal: AbortSignal.timeout(60000),
          });
        }, parse ? PARSE_INTERVAL_MS : 0);
        if (res.status === 429 || res.status >= 500) throw Object.assign(new Error(`HTTP ${res.status}`), { retry: true });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.error) throw Object.assign(new Error(`API: ${json.error.code} ${json.error.info}`), { retry: json.error.code === 'ratelimited' });
        return json;
      } catch (e) {
        lastErr = e;
        if (!(e.retry || e.name === 'TimeoutError') || i === this.retries) break;
        await sleep(5000 * 2 ** i);
      }
    }
    throw new Error(`Liquipedia gagal: ${lastErr?.message}`);
  }

  /** Semua judul halaman berawalan `prefix` (namespace utama). */
  async listPages(prefix) {
    const titles = [];
    let cont = {};
    do {
      const j = await this.#call({ action: 'query', list: 'allpages', apprefix: prefix, aplimit: '500', ...cont });
      titles.push(...(j.query?.allpages ?? []).map((p) => p.title));
      cont = j.continue ?? null;
    } while (cont);
    return titles;
  }

  /** Revisi terkini untuk banyak judul sekaligus (tanpa isi halaman): Map(judul -> {revid, timestamp}). */
  async revisions(titles) {
    const out = new Map();
    for (let i = 0; i < titles.length; i += 50) {
      const chunk = titles.slice(i, i + 50);
      const j = await this.#call({ action: 'query', prop: 'revisions', rvprop: 'ids|timestamp', rvslots: 'main', titles: chunk.join('|') });
      for (const p of j.query?.pages ?? []) {
        const r = p.revisions?.[0];
        if (r) out.set(p.title, { revid: r.revid, timestamp: r.timestamp });
      }
    }
    return out;
  }

  /** Wikitext satu halaman via action=query (bukan action=parse). */
  async wikitext(title) {
    const j = await this.#call({ action: 'query', prop: 'revisions', rvprop: 'content|ids|timestamp', rvslots: 'main', titles: title });
    const page = j.query?.pages?.[0];
    const rev = page?.revisions?.[0];
    if (!rev) throw new Error(`Halaman tidak ditemukan: ${title}`);
    return { wikitext: rev.slots.main.content, revid: rev.revid, timestamp: rev.timestamp };
  }
}
