import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { Hero } from '../types';
import { searchHeroes } from '../lib/search';
import { HeroIcon } from './HeroIcon';

/** Daftar hero berbentuk chip; tanpa `onRemove` menjadi hanya lihat. */
export function HeroChips({ ids, byId, onRemove }: { ids: number[]; byId: Map<number, Hero>; onRemove?: (id: number) => void }) {
  if (!ids.length) return <p className="muted">Belum ada.</p>;
  return (
    <ul className="hero-chips">
      {ids.map((id) => {
        const h = byId.get(id);
        return (
          <li key={id} className="hero-chip">
            <HeroIcon hero={h} size={28} />
            <span>{h?.name ?? `Hero ${id}`}</span>
            {onRemove && (
              <button type="button" aria-label={`Hapus ${h?.name}`} onClick={() => onRemove(id)}>
                <X size={14} aria-hidden />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Kolom cari ringkas: ketik lalu pilih hero. */
export function HeroAdd({ heroes, exclude, onAdd, label }: { heroes: Hero[]; exclude: number[]; onAdd: (id: number) => void; label: string }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => (q ? searchHeroes(heroes, q).filter((h) => !exclude.includes(h.id)).slice(0, 6) : []), [heroes, q, exclude]);
  const choose = (id: number) => {
    onAdd(id);
    setQ('');
  };
  return (
    <div className="hero-add">
      <input
        className="input"
        placeholder={label}
        aria-label={label}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && list[0]) {
            e.preventDefault();
            choose(list[0].id);
          }
        }}
      />
      {list.length > 0 && (
        <ul className="hero-add__list">
          {list.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => choose(h.id)}>
                <HeroIcon hero={h} size={24} />
                {h.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
