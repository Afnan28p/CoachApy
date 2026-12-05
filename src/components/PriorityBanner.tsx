import { useState } from 'react';
import { X } from 'lucide-react';
import { LANE_LABEL } from '../types';
import type { Model, PriorityInfo } from '../lib/engine';
import { fmtPct, signedPct } from '../lib/engine';
import { HeroIcon } from './HeroIcon';

interface Props {
  info: PriorityInfo;
  model: Model;
  /** kunci unik per giliran; banner yang ditutup muncul lagi di giliran berikutnya */
  turnKey: string;
  onPick: (id: number) => void;
}

export function PriorityBanner({ info, model, turnKey, onPick }: Props) {
  const [closed, setClosed] = useState<string | null>(null);
  const { banner, warning, team } = info;
  if (!banner && !warning && !team) return null;
  const hidden = closed === turnKey;

  const stats = (id: number) => `win rate ${fmtPct(model.win(id))}%`;

  return (
    <div className="prio-wrap">
      {banner && !hidden && (
        <div className="prio prio--go" role="status">
          <button type="button" className="prio__main" onClick={() => onPick(banner.heroId)}>
            <HeroIcon hero={model.byId.get(banner.heroId)} size={48} />
            <span className="prio__body">
              <span className="prio__tags">
                <b className="tag tag--prio">PRIORITY PICK</b>
                {banner.deny && <b className="tag tag--deny">DENY PICK</b>}
              </span>
              <strong>{model.name(banner.heroId)}</strong>
              <small>
                {banner.reason} · {stats(banner.heroId)}
              </small>
              {banner.deny && <small>Ambil agar tidak jatuh ke lawan (cocok untuk lane kosong lawan).</small>}
            </span>
          </button>
          <button type="button" className="prio__close" onClick={() => setClosed(turnKey)} aria-label="Tutup banner">
            <X size={18} aria-hidden />
          </button>
        </div>
      )}
      {warning && (
        <div className="prio prio--warn" role="alert">
          <HeroIcon hero={model.byId.get(warning.heroId)} size={40} />
          <span className="prio__body">
            <strong>Hero meta lepas: {model.name(warning.heroId)}</strong>
            <small>
              Tapi di-counter {model.name(warning.counterBy)} ({signedPct(warning.counterAdv)} win rate). Contest {fmtPct(model.contest(warning.heroId), 0)}%, {stats(warning.heroId)}.
            </small>
          </span>
        </div>
      )}
      {team && (
        <div className="prio prio--team">
          <button type="button" className="prio__main" onClick={() => onPick(team.heroId)}>
            <HeroIcon hero={model.byId.get(team.heroId)} size={40} />
            <span className="prio__body">
              <span className="prio__tags">
                <b className="tag tag--team">Priority pick untuk tim ({team.lanes.map((l) => LANE_LABEL[l]).join(' / ')})</b>
                {team.deny && <b className="tag tag--deny">DENY PICK</b>}
              </span>
              <strong>{model.name(team.heroId)}</strong>
              <small>
                {team.reason} · {stats(team.heroId)}
              </small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
