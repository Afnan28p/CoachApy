import { Component, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

/* ------------------------------ Notifikasi singkat ------------------------------ */

let items: { id: number; text: string }[] = [];
let seq = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

export function toast(text: string) {
  const id = ++seq;
  items = [...items.slice(-2), { id, text }];
  emit();
  setTimeout(() => {
    items = items.filter((t) => t.id !== id);
    emit();
  }, 2600);
}

export function Toaster() {
  const list = useSyncExternalStore(
    (s) => {
      subs.add(s);
      return () => subs.delete(s);
    },
    () => items,
  );
  return (
    <div className="toasts" role="status">
      {list.map((t) => (
        <div key={t.id} className="toast">
          <Check size={16} aria-hidden />
          {t.text}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------ Skeleton ------------------------------ */

export function PageSkeleton() {
  return (
    <main className="app" aria-busy="true" aria-label="Memuat halaman">
      <span className="sk sk--title" />
      <span className="sk sk--bar" />
      <div className="sk-grid">
        <span className="sk sk--block" />
        <span className="sk sk--block" />
      </div>
    </main>
  );
}

/* ------------------------------ Batas galat ------------------------------ */

/** Setelah deploy baru, berkas halaman lama bisa hilang; tawarkan muat ulang, bukan layar kosong. */
export class PageBoundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="app">
        <p className="note">Halaman ini gagal dimuat. Periksa koneksi lalu coba lagi.</p>
        <button type="button" className="btn btn--primary" onClick={() => location.reload()}>
          Muat ulang
        </button>
      </main>
    );
  }
}
