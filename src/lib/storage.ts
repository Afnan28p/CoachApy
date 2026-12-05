export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* penyimpanan penuh / diblokir: abaikan, aplikasi tetap jalan */
  }
}

export interface HistoryItem {
  id: string;
  ts: number;
  templateId: string;
  tier: string;
  days: number;
  side: 'blue' | 'red';
  patch: string;
  actions: number[];
}

export const KEYS = {
  settings: 'da:settings',
  draft: 'da:draft',
  history: 'da:history',
  freq: 'da:freq',
  pool: 'da:pool',
};
