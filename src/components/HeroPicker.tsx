import { useMemo, useState } from 'react';
import type { Hero, Lane, Role } from '../types';
import { LANES, LANE_LABEL, ROLES, ROLE_LABEL } from '../types';
import type { LaneProfile } from '../lib/lanes';
import { searchHeroes } from '../lib/search';
import { HeroIcon } from './HeroIcon';

interface Props {
  heroes: Hero[];
  unavailable: Set<number>;
  freq: Record<string, number>;
  disabled?: boolean;
  onPick: (id: number) => void;
  /** mode pool: tandai hero terpilih */
  selected?: Set<number>;
  /** sembunyikan bagian "Sering dipakai" */
  hideFrequent?: boolean;
  /** bila ada: filter lane aktif, termasuk hero flex */
  lanes?: LaneProfile;
}

export function HeroPicker({ heroes, unavailable, freq, disabled, onPick, selected, hideFrequent, lanes }: Props) {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<Role | 'all'>('all');
  const [lane, setLane] = useState<Lane | 'all'>('all');
  const useOf = (id: number) => (lane === 'all' ? undefined : lanes?.[id]?.lanes.find((l) => l.lane === lane && l.valid));

  const list = useMemo(() => {
    const byRole = searchHeroes(heroes, query).filter((h) => role === 'all' || h.roles.includes(role));
    if (lane === 'all' || !lanes) return byRole;
    const inLane = (id: number) => lanes[id]?.lanes.find((l) => l.lane === lane && l.valid);
    // hero yang lane utamanya di sini tampil lebih dulu, lalu hero flex dari pemakaian terbesar
    return byRole
      .filter((h) => inLane(h.id))
      .sort((a, b) => Number(inLane(b.id)!.primary) - Number(inLane(a.id)!.primary) || inLane(b.id)!.share - inLane(a.id)!.share);
  }, [heroes, query, role, lane, lanes]);

  const frequent = useMemo(() => {
    if (hideFrequent || query || role !== 'all' || lane !== 'all') return [];
    return heroes
      .filter((h) => (freq[h.id] ?? 0) > 0)
      .sort((a, b) => (freq[b.id] ?? 0) - (freq[a.id] ?? 0))
      .slice(0, 8);
  }, [heroes, freq, query, role, lane, hideFrequent]);

  const choose = (h: Hero) => {
    if (disabled || unavailable.has(h.id)) return;
    onPick(h.id);
    setQuery('');
  };

  const cell = (h: Hero) => {
    const off = disabled || unavailable.has(h.id);
    const use = useOf(h.id);
    return (
      <button
        key={h.id}
        type="button"
        className={`cell${off ? ' cell--off' : ''}${selected?.has(h.id) ? ' cell--sel' : ''}`}
        disabled={off}
        onClick={() => choose(h)}
        aria-label={h.name}
        aria-pressed={selected ? selected.has(h.id) : undefined}
      >
        <HeroIcon hero={h} size={52} />
        <span className="cell__name">{h.name}</span>
        {use && !use.primary && <span className="cell__flex">Flex {Math.round(use.share * 100)}%</span>}
      </button>
    );
  };

  return (
    <section className="card picker" aria-label="Pilih hero">
      <input
        className="search"
        type="search"
        inputMode="search"
        placeholder="Cari hero… (mis. fan, gusi)"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const first = list.find((h) => !unavailable.has(h.id));
            if (first) choose(first);
          }
        }}
        aria-label="Cari hero"
      />
      <div className="chips" aria-label="Filter role">
        <button type="button" className={`chip${role === 'all' ? ' chip--on' : ''}`} onClick={() => setRole('all')}>
          Semua
        </button>
        {ROLES.map((r) => (
          <button key={r} type="button" className={`chip${role === r ? ' chip--on' : ''}`} onClick={() => setRole(r)}>
            {ROLE_LABEL[r]}
          </button>
        ))}
      </div>
      {lanes && (
        <div className="chips" aria-label="Filter lane">
          <button type="button" className={`chip${lane === 'all' ? ' chip--on' : ''}`} onClick={() => setLane('all')}>
            Semua lane
          </button>
          {LANES.map((l) => (
            <button key={l} type="button" className={`chip${lane === l ? ' chip--on' : ''}`} onClick={() => setLane(l)}>
              {LANE_LABEL[l]}
            </button>
          ))}
        </div>
      )}
      {frequent.length > 0 && (
        <>
          <h4 className="subhead">Sering dipakai</h4>
          <div className="grid">{frequent.map(cell)}</div>
          <h4 className="subhead">Semua hero</h4>
        </>
      )}
      <div className="grid">{list.map(cell)}</div>
      {list.length === 0 && <p className="muted">Hero tidak ditemukan.</p>}
    </section>
  );
}
