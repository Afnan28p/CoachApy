import type { ReactNode } from 'react';
import type { Scored } from '../types';
import { ROLE_LABEL } from '../types';
import type { Model } from '../lib/engine';
import { HeroIcon } from './HeroIcon';

interface Props {
  title: string;
  subtitle?: string;
  items: Scored[];
  model: Model;
  kind: 'prob' | 'score';
  highlight?: boolean;
  empty?: string;
  /** ketuk baris = isi slot dengan hero tsb (mempercepat input) */
  onPick?: (id: number) => void;
  limit?: number;
  /** konten di atas daftar (mis. banner Priority Pick) */
  top?: ReactNode;
}

export function ResultList({ title, subtitle, items, model, kind, highlight, empty, onPick, limit = 5, top: topSlot }: Props) {
  const top = items.slice(0, limit);
  const maxVal = Math.max(...top.map((t) => t.value), 1e-9);
  return (
    <section className={`card panel${highlight ? ' panel--active' : ''}`} aria-label={title}>
      <header className="panel__head">
        <h3>{title}</h3>
        {subtitle && <p className="muted">{subtitle}</p>}
      </header>
      {topSlot}
      {top.length === 0 ? (
        <p className="muted">{empty ?? 'Belum ada data.'}</p>
      ) : (
        <ol className="results">
          {top.map((it, i) => {
            const hero = model.byId.get(it.heroId);
            return (
              <li key={it.heroId} style={{ animationDelay: `${i * 35}ms` }}>
                <button type="button" className="result" onClick={() => onPick?.(it.heroId)} disabled={!onPick}>
                  <span className="result__rank">{i + 1}</span>
                  <HeroIcon hero={hero} size={44} />
                  <span className="result__body">
                    <span className="result__top">
                      <strong>{hero?.name}</strong>
                      <span className="result__roles">{hero?.roles.map((r) => ROLE_LABEL[r]).join(' · ')}</span>
                      {it.priority && <b className="tag tag--prio">PRIORITY</b>}
                      {it.deny && <b className="tag tag--deny">DENY PICK</b>}
                      {it.snap && <b className="tag tag--snap">Kemungkinan snap pick</b>}
                    </span>
                    <span className="bar" aria-hidden>
                      <span className="bar__fill" style={{ width: `${Math.max(4, (it.value / maxVal) * 100)}%` }} />
                    </span>
                    <span className="result__reasons">
                      {it.reasons.length ? (
                        it.reasons.map((r) => <em key={r}>{r}</em>)
                      ) : (
                        <em className="muted">Berdasarkan statistik umum</em>
                      )}
                    </span>
                  </span>
                  <span className="result__value">
                    {kind === 'prob' ? `${Math.round(it.value * 100)}%` : it.value}
                    {kind === 'score' && <small>skor</small>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
