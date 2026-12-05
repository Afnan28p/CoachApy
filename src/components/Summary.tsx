import type { Lane, Side } from '../types';
import { LANE_LABEL, ROLES, ROLE_LABEL, SIDE_LABEL } from '../types';
import type { DraftView } from '../lib/draft';
import type { Model } from '../lib/engine';
import { fmtPct, summarize, teamRoles } from '../lib/engine';
import { HeroIcon } from './HeroIcon';

export function Summary({ view, model, meSide, fixed }: { view: DraftView; model: Model; meSide: Side | null; fixed?: Map<number, Lane> }) {
  const { matchups, unplacedBlue, unplacedRed } = summarize(model, view.picks.blue, view.picks.red, fixed);
  const roles: Record<Side, Set<string>> = {
    blue: teamRoles(model, view.picks.blue),
    red: teamRoles(model, view.picks.red),
  };

  const cell = (id: number | null) =>
    id === null ? (
      <span className="muted">—</span>
    ) : (
      <span className="mu__hero">
        <HeroIcon hero={model.byId.get(id)} size={28} />
        {model.name(id)}
      </span>
    );

  return (
    <section className="card summary" aria-label="Ringkasan draft">
      <h3>Ringkasan draft</h3>
      <div className="table-wrap">
        <table className="mu">
          <thead>
            <tr>
              <th>Lane</th>
              <th className="blue">Biru</th>
              <th>Counter</th>
              <th className="red">Merah</th>
            </tr>
          </thead>
          <tbody>
            {matchups.map((m) => {
              const adv = m.blueAdv;
              const cls = adv === null || Math.abs(adv) < 0.005 ? '' : adv > 0 ? 'good-blue' : 'good-red';
              return (
                <tr key={m.lane}>
                  <th scope="row">{LANE_LABEL[m.lane]}</th>
                  <td>{cell(m.blue)}</td>
                  <td className={`mu__adv ${cls}`}>
                    {adv === null || Math.abs(adv) < 0.0005
                      ? '—'
                      : `${adv > 0 ? 'Biru' : 'Merah'} +${fmtPct(Math.abs(adv))}%`}
                  </td>
                  <td>{cell(m.red)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {(unplacedBlue.length > 0 || unplacedRed.length > 0) && (
        <p className="muted">
          Hero di luar lane standar: {[...unplacedBlue, ...unplacedRed].map((id) => model.name(id)).join(', ')}
        </p>
      )}
      <div className="roles">
        {(['blue', 'red'] as Side[]).map((side) => (
          <div key={side}>
            <h4>
              {SIDE_LABEL[side]}
              {side === meSide ? ' (kamu)' : ''}: role terisi
            </h4>
            <div className="chips">
              {ROLES.map((r) => (
                <span key={r} className={`chip chip--static${roles[side].has(r) ? ' chip--on' : ''}`}>
                  {ROLE_LABEL[r]}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="muted">
        Selisih dihitung dari data counter 1-lawan-1 (poin win rate); lane diperkirakan dari penugasan hero yang paling
        mungkin.
      </p>
    </section>
  );
}
