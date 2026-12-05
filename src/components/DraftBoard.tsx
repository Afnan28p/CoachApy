import { useMemo } from 'react';
import type { Lane, Side } from '../types';
import { LANE_LABEL, SIDE_LABEL } from '../types';
import type { DraftView } from '../lib/draft';
import type { Model } from '../lib/engine';
import { laneState } from '../lib/engine';
import { HeroIcon } from './HeroIcon';

interface Props {
  view: DraftView;
  model: Model;
  /** sisi pengguna; null di mode latihan (tidak ada sisi "kamu") */
  meSide: Side | null;
  /** lane yang dipilih pengguna untuk hero flex */
  fixed?: Map<number, Lane>;
  onCycleLane?: (id: number, current: Lane | null) => void;
}

function Team({ side, view, model, meSide, fixed, onCycleLane }: Props & { side: Side }) {
  const banSlots = view.steps.filter((s) => s.type === 'ban' && s.side === side).length;
  const picks = view.picks[side];
  const bans = view.bans[side];
  const lanes = useMemo(() => laneState(model, picks, fixed).best, [model, picks, fixed]);
  const active = view.step?.side === side ? view.step.type : null;

  return (
    <div className={`team team--${side}`}>
      <h3 className="team__title">
        {SIDE_LABEL[side]}
        {side === meSide && <span className="badge">kamu</span>}
      </h3>
      <div className="bans" aria-label={`Ban ${SIDE_LABEL[side]}`}>
        {Array.from({ length: banSlots }, (_, i) => {
          const id = bans[i];
          const isActive = active === 'ban' && i === bans.length;
          return (
            <div
              key={i}
              className={`slot slot--ban${isActive ? ' slot--active' : ''}${id ? ' slot--filled' : ''}`}
              title={id ? model.name(id) : 'Ban'}
            >
              {id ? <HeroIcon hero={model.byId.get(id)} size={32} /> : <span className="slot__n">{i + 1}</span>}
            </div>
          );
        })}
      </div>
      <ol className="picks">
        {Array.from({ length: 5 }, (_, i) => {
          const id = picks[i];
          const isActive = active === 'pick' && i === picks.length;
          const lane = id ? lanes.get(id) : null;
          return (
            <li key={i} className={`slot slot--pick${isActive ? ' slot--active' : ''}${id ? ' slot--filled' : ''}`}>
              {id ? (
                <>
                  <HeroIcon hero={model.byId.get(id)} className="portrait" />
                  <span className="slot__label">
                    <strong>{model.name(id)}</strong>
                    {onCycleLane && model.laneCount(id) > 1 ? (
                      <button
                        type="button"
                        className="lane-btn"
                        aria-label={`Ganti lane ${model.name(id)}, sekarang ${lane ? LANE_LABEL[lane] : 'belum ada'}`}
                        title="Ketuk untuk ganti lane"
                        onClick={() => onCycleLane(id, lane ?? null)}
                      >
                        {lane ? LANE_LABEL[lane] : '—'}
                      </button>
                    ) : (
                      <small>{lane ? LANE_LABEL[lane] : '—'}</small>
                    )}
                  </span>
                </>
              ) : (
                <span className="slot__empty">Pick {i + 1}</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function DraftBoard(props: Props) {
  return (
    <section className="board" aria-label="Draft board">
      <Team {...props} side="blue" />
      <Team {...props} side="red" />
    </section>
  );
}
