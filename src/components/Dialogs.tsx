import type { ReactNode } from 'react';
import type { Hero } from '../types';
import { SIDE_LABEL } from '../types';
import type { HistoryItem } from '../lib/storage';
import { HeroPicker } from './HeroPicker';
import { getTemplate } from '../lib/draft';

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="modal__box" onClick={(e) => e.stopPropagation()}>
        <header className="modal__head">
          <h2>{title}</h2>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Tutup
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

export function PoolDialog({
  heroes,
  pool,
  onToggle,
  onClear,
  onClose,
}: {
  heroes: Hero[];
  pool: Set<number>;
  onToggle: (id: number) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Hero pool-ku" onClose={onClose}>
      <p className="muted">
        Ketuk hero yang kamu kuasai. Disimpan di perangkat ini saja. ({pool.size} dipilih)
      </p>
      <HeroPicker heroes={heroes} unavailable={new Set()} freq={{}} hideFrequent selected={pool} onPick={onToggle} />
      <button type="button" className="btn" onClick={onClear} disabled={pool.size === 0}>
        Kosongkan pool
      </button>
    </Modal>
  );
}

export function HistoryDialog({
  items,
  heroName,
  onLoad,
  onDelete,
  onClose,
}: {
  items: HistoryItem[];
  heroName: (id: number) => string;
  onLoad: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Riwayat draft" onClose={onClose}>
      {items.length === 0 ? (
        <p className="muted">Belum ada draft yang selesai. Draft tersimpan otomatis di perangkat ini setelah 10 pick terisi.</p>
      ) : (
        <ul className="history">
          {items.map((h) => {
            const tpl = getTemplate(h.templateId);
            const picks = (side: 'blue' | 'red') =>
              h.actions
                .map((id, i) => ({ id, s: tpl.steps[i] }))
                .filter((x) => x.s?.type === 'pick' && x.s.side === side)
                .map((x) => heroName(x.id))
                .join(', ');
            return (
              <li key={h.id} className="history__item">
                <div>
                  <strong>{new Date(h.ts).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</strong>
                  <small className="muted">
                    {' '}
                    · {tpl.name} · {h.tier} · patch {h.patch} · sisi {SIDE_LABEL[h.side]}
                  </small>
                </div>
                <p className="blue">Biru: {picks('blue')}</p>
                <p className="red">Merah: {picks('red')}</p>
                <div className="row">
                  <button type="button" className="btn" onClick={() => onLoad(h)}>
                    Lihat
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={() => onDelete(h.id)}>
                    Hapus
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
