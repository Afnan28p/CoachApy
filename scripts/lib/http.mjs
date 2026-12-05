// Utilitas HTTP bersama: retry + timeout, dan pembatas laju untuk API yang punya aturan ketat.
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET JSON dengan retry eksponensial. `shouldRetry` bisa menolak retry untuk error permanen. */
export async function getJson(url, { headers = {}, retries = 3, timeoutMs = 30000, baseDelayMs = 600 } = {}) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return await res.json();
    } catch (e) {
      lastErr = e;
      if (e.status && e.status >= 400 && e.status < 500 && e.status !== 429) break; // error permanen
      if (i < retries) await sleep(baseDelayMs * 2 ** i);
    }
  }
  throw new Error(`GET ${url} gagal: ${lastErr?.message}`);
}

/** Menjalankan `worker` pada tiap item dengan batas konkurensi. */
export async function pool(items, worker, concurrency) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, run));
  return results;
}

/** Pembatas laju: menjamin jeda minimum antar panggilan (serial). */
export class RateLimiter {
  constructor(minIntervalMs, now = () => Date.now(), wait = sleep) {
    this.minIntervalMs = minIntervalMs;
    this.now = now;
    this.wait = wait;
    this.last = 0;
    this.chain = Promise.resolve();
  }
  /** Jalankan `fn` setelah jeda yang cukup sejak panggilan sebelumnya. */
  schedule(fn, extraIntervalMs = 0) {
    const run = async () => {
      const gap = Math.max(this.minIntervalMs, extraIntervalMs);
      const delta = this.now() - this.last;
      if (delta < gap) await this.wait(gap - delta);
      try {
        return await fn();
      } finally {
        this.last = this.now();
      }
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => {});
    return p;
  }
}
