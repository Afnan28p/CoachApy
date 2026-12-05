import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Star } from 'lucide-react';
import type { Lane } from '../types';
import { LANES, LANE_LABEL } from '../types';
import { loadHeroLanes } from '../lib/data';
import { fmtPct } from '../lib/engine';
import type { HeroLanes, HeroLanesFile, LaneMode, LaneOverrides } from '../lib/lanes';
import { LANE_CONFIG, SOURCE_LABEL, buildProfile, loadOverrides, saveOverrides, validLanes } from '../lib/lanes';
import { searchHeroes } from '../lib/search';
import { useHeroes } from '../lib/useGameData';
import { toast } from '../components/Feedback';
import { HeroIcon } from '../components/HeroIcon';

function LaneBars({ data }: { data: HeroLanes }) {
  return (
    <ul className="lane-bars">
      {data.lanes.map((l) => (
        <li key={l.lane} className={l.valid ? '' : 'is-off'}>
          <span className="lane-bars__name">
            {LANE_LABEL[l.lane]}
            {l.primary && <Star size={11} aria-label="Lane utama" className="lane-bars__star" />}
          </span>
          <span className="bar" aria-hidden>
            <span className="bar__fill" style={{ width: `${Math.max(3, l.share * 100)}%` }} />
          </span>
          <span className="lane-bars__val">{fmtPct(l.share, 0)}%</span>
        </li>
      ))}
    </ul>
  );
}

function Editor({ heroId, data, overrides, onChange }: { heroId: number; data: HeroLanes; overrides: LaneOverrides; onChange: (o: LaneOverrides) => void }) {
  const current = overrides[heroId] ?? { lanes: validLanes(data).map((l) => l.lane), primary: data.lanes[0].lane };
  const set = (lanes: Lane[], primary: Lane) => onChange({ ...overrides, [heroId]: { lanes, primary: lanes.includes(primary) ? primary : lanes[0] } });
  return (
    <div className="lane-edit">
      <div className="chips" aria-label="Lane manual">
        {LANES.map((l) => {
          const on = current.lanes.includes(l);
          return (
            <button
              key={l}
              type="button"
              className={`chip${on ? ' chip--on' : ''}`}
              aria-pressed={on}
              onClick={() => {
                const next = on ? current.lanes.filter((x) => x !== l) : [...current.lanes, l];
                if (next.length) set(next, current.primary);
              }}
            >
              {LANE_LABEL[l]}
            </button>
          );
        })}
      </div>
      {current.lanes.length > 1 && (
        <label className="field">
          <span>Lane utama</span>
          <select value={current.primary} aria-label="Lane utama" onChange={(e) => set(current.lanes, e.target.value as Lane)}>
            {current.lanes.map((l) => (
              <option key={l} value={l}>
                {LANE_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
      )}
      {overrides[heroId] && (
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => {
            const next = { ...overrides };
            delete next[heroId];
            onChange(next);
          }}
        >
          <RotateCcw size={16} aria-hidden />
          Kembali ke data
        </button>
      )}
    </div>
  );
}

export default function HeroLanesPage() {
  const { heroes } = useHeroes();
  const [file, setFile] = useState<HeroLanesFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<LaneMode>('ranked');
  const [q, setQ] = useState('');
  const [onlyFlex, setOnlyFlex] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [overrides, setOverrides] = useState<LaneOverrides>(loadOverrides);

  useEffect(() => {
    let alive = true;
    loadHeroLanes()
      .then((r) => alive && setFile(r.data))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const profile = useMemo(() => (heroes && file ? buildProfile(heroes, file, mode, overrides) : null), [heroes, file, mode, overrides]);
  const list = useMemo(() => {
    if (!heroes || !profile) return [];
    const found = searchHeroes(heroes, q);
    return onlyFlex ? found.filter((h) => validLanes(profile[h.id]).length > 1) : found;
  }, [heroes, profile, q, onlyFlex]);

  const change = (o: LaneOverrides) => {
    setOverrides(o);
    saveOverrides(o);
    toast('Lane hero diperbarui');
  };
  const updated = file ? new Date(file.generatedAt).toLocaleDateString('id-ID', { dateStyle: 'medium' }) : '—';

  return (
    <main className="app">
      <div className="top">
        <div>
          <h1>Lane hero</h1>
          <p className="muted">
            Lane dianggap valid mulai {fmtPct(LANE_CONFIG.minShare, 0)}% pemakaian. Data diperbarui {updated}.
          </p>
        </div>
      </div>
      {failed && <p className="note">Data lane belum tersedia. Jalankan "npm run mpl" lalu muat ulang.</p>}

      <section className="card stack" aria-label="Filter lane hero">
        <div className="seg">
          <button type="button" className={`seg__btn${mode === 'ranked' ? ' seg__btn--on' : ''}`} aria-pressed={mode === 'ranked'} onClick={() => setMode('ranked')}>
            Ranked
          </button>
          <button type="button" className={`seg__btn${mode === 'pro' ? ' seg__btn--on' : ''}`} aria-pressed={mode === 'pro'} onClick={() => setMode('pro')}>
            Pro MPL
          </button>
        </div>
        <input className="search" type="search" placeholder="Cari hero" aria-label="Cari hero" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="check">
          <input type="checkbox" checked={onlyFlex} onChange={(e) => setOnlyFlex(e.target.checked)} />
          <span>Hanya hero flex</span>
        </label>
        <p className="muted">
          {mode === 'pro'
            ? `Persentase dari pick MPL, urut lane menurut Liquipedia (${Math.round((file?.agreement ?? 0) * 100)}% cocok dengan lane resmi).`
            : 'Rone Arena tidak punya pemakaian lane per tier, jadi Ranked memakai lane resmi ditambah lane yang valid di MPL. Angkanya sama untuk semua tier.'}
        </p>
      </section>

      <ul className="lane-list">
        {profile &&
          list.map((h) => {
            const d = profile[h.id];
            const flex = validLanes(d).length > 1;
            return (
              <li key={h.id} className="card" aria-label={h.name}>
                <div className="lane-row">
                  <HeroIcon hero={h} size={40} />
                  <div className="lane-row__body">
                    <div className="lane-row__top">
                      <strong>{h.name}</strong>
                      {flex && <b className="tag tag--flex">Flex</b>}
                      {d.source === 'manual' ? <b className="tag tag--manual">manual</b> : <small className="muted">{SOURCE_LABEL[d.source]}{d.sample ? `, ${d.sample} pick` : ''}</small>}
                    </div>
                    <LaneBars data={d} />
                  </div>
                  <button type="button" className="btn btn--ghost" aria-expanded={open === h.id} aria-label={`Atur lane ${h.name}`} onClick={() => setOpen(open === h.id ? null : h.id)}>
                    Atur
                  </button>
                </div>
                {open === h.id && <Editor heroId={h.id} data={d} overrides={overrides} onChange={change} />}
              </li>
            );
          })}
      </ul>
    </main>
  );
}
