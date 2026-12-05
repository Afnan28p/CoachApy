import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { uid } from '../lib/board';
import { useHeroes } from '../lib/useGameData';
import type { PlayerLine, ScrimNote } from '../lib/workspace';
import { activeTeam, parseTime, patchTeam, removeScrim, safeUrl, updateWorkspace, upsertScrim, useWorkspace, vodAt } from '../lib/workspace';
import { HeroAdd, HeroChips } from '../components/HeroChips';

export default function ScrimEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const team = activeTeam(useWorkspace());
  const scrim = team?.scrims.find((s) => s.id === id);
  const { heroes, byId } = useHeroes();
  const [time, setTime] = useState('');
  const [label, setLabel] = useState('');

  if (!team || !scrim) {
    return (
      <main className="app">
        <p className="note">Catatan scrim tidak ditemukan di workspace ini.</p>
        <Link to="/tim" className="btn">
          Kembali ke workspace
        </Link>
      </main>
    );
  }

  const save = (patch: Partial<ScrimNote>) => updateWorkspace((s) => patchTeam(s, team.id, (t) => upsertScrim(t, { ...scrim, ...patch })));
  const remove = () => {
    if (!window.confirm(`Hapus catatan scrim melawan ${scrim.opponent}?`)) return;
    updateWorkspace((s) => patchTeam(s, team.id, (t) => removeScrim(t, scrim.id)));
    nav('/tim');
  };
  const addMark = (e: FormEvent) => {
    e.preventDefault();
    if (parseTime(time) === null || !label.trim()) return;
    const marks = [...scrim.marks, { id: uid(), time: time.trim(), label: label.trim() }].sort((a, b) => (parseTime(a.time) ?? 0) - (parseTime(b.time) ?? 0));
    save({ marks });
    setTime('');
    setLabel('');
  };
  const vodInvalid = scrim.vod.trim() !== '' && !safeUrl(scrim.vod);
  const heroList = (title: string, key: 'ourPicks' | 'enemyPicks') => (
    <section className="card stack" aria-label={title}>
      <h3 className="side-h">{title}</h3>
      <HeroChips ids={scrim[key]} byId={byId} onRemove={(x) => save({ [key]: scrim[key].filter((h) => h !== x) })} />
      {heroes && scrim[key].length < 5 && (
        <HeroAdd heroes={heroes} exclude={[...scrim.ourPicks, ...scrim.enemyPicks]} label={`Tambah hero ${title.toLowerCase()}`} onAdd={(x) => save({ [key]: [...scrim[key], x] })} />
      )}
    </section>
  );

  return (
    <main className="app">
      <div className="topbar">
        <Link to="/tim" className="btn btn--ghost" aria-label="Kembali ke workspace">
          <ArrowLeft size={16} aria-hidden />
        </Link>
        <input className="topbar__title" aria-label="Nama lawan scrim" maxLength={120} value={scrim.opponent} onChange={(e) => save({ opponent: e.target.value })} />
        <button type="button" className="btn btn--ghost" aria-label="Hapus catatan scrim" onClick={remove}>
          <Trash2 size={16} aria-hidden />
        </button>
      </div>

      <section className="card" aria-label="Hasil scrim">
        <div className="row row--wrap">
          <label className="field">
            <span>Tanggal</span>
            <input className="input" type="date" value={scrim.date} onChange={(e) => save({ date: e.target.value })} />
          </label>
          <label className="field">
            <span>Hasil</span>
            <select value={scrim.result} onChange={(e) => save({ result: e.target.value as ScrimNote['result'] })} aria-label="Hasil">
              <option value="win">Menang</option>
              <option value="loss">Kalah</option>
              <option value="draw">Seri</option>
            </select>
          </label>
          <label className="field">
            <span>Skor</span>
            <input className="input" placeholder="2-1" maxLength={12} value={scrim.score} onChange={(e) => save({ score: e.target.value })} />
          </label>
        </div>
      </section>

      <div className="plan-grid">
        {heroList('Draft kita', 'ourPicks')}
        {heroList('Draft lawan', 'enemyPicks')}

        <section className="card stack plan-wide" aria-label="Catatan umum">
          <h3 className="side-h">Catatan umum</h3>
          <textarea className="input" rows={4} maxLength={4000} aria-label="Catatan umum scrim" value={scrim.notes} onChange={(e) => save({ notes: e.target.value })} />
        </section>

        <section className="card stack" aria-label="Catatan per pemain">
          <h3 className="side-h">Catatan per pemain</h3>
          {team.members.length === 0 && <p className="muted">Tambahkan anggota tim dulu di workspace.</p>}
          {team.members.map((m) => {
            const line = scrim.playerStats[m.id];
            const setLine = (patch: Partial<PlayerLine>) => save({ playerStats: { ...scrim.playerStats, [m.id]: { ...(line ?? { k: 0, d: 0, a: 0 }), ...patch } } });
            const num = (key: 'k' | 'd' | 'a', label: string) => (
              <label className="field">
                <span>{label}</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={99}
                  inputMode="numeric"
                  aria-label={`${label} ${m.name}`}
                  value={line?.[key] ?? ''}
                  onChange={(e) => setLine({ [key]: Math.max(0, Math.min(99, Number(e.target.value) || 0)) })}
                />
              </label>
            );
            return (
              <div key={m.id} className="stack player-line">
                <b className="font-display">{m.name}</b>
                <div className="row">
                  <label className="field player-line__hero">
                    <span>Hero</span>
                    <select aria-label={`Hero ${m.name}`} value={line?.hero ?? ''} onChange={(e) => setLine({ hero: e.target.value ? Number(e.target.value) : undefined })}>
                      <option value="">—</option>
                      {scrim.ourPicks.map((h) => (
                        <option key={h} value={h}>
                          {byId.get(h)?.name ?? `Hero ${h}`}
                        </option>
                      ))}
                    </select>
                  </label>
                  {num('k', 'Kill')}
                  {num('d', 'Death')}
                  {num('a', 'Assist')}
                </div>
                <textarea
                  className="input"
                  rows={2}
                  maxLength={1000}
                  placeholder="Catatan"
                  aria-label={`Catatan ${m.name}`}
                  value={scrim.playerNotes[m.id] ?? ''}
                  onChange={(e) => save({ playerNotes: { ...scrim.playerNotes, [m.id]: e.target.value } })}
                />
              </div>
            );
          })}
        </section>

        <section className="card stack" aria-label="VOD">
          <h3 className="side-h">VOD</h3>
          <input className="input" type="url" placeholder="https://youtube.com/watch?v=..." aria-label="Link VOD" value={scrim.vod} onChange={(e) => save({ vod: e.target.value })} />
          {vodInvalid && <p className="note">Link harus diawali http:// atau https://.</p>}
          <form className="row" onSubmit={addMark}>
            <input className="input input--time" placeholder="12:34" aria-label="Waktu penanda" value={time} onChange={(e) => setTime(e.target.value)} />
            <input className="input" placeholder="Salah rotasi ke Lord" aria-label="Isi penanda" maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} />
            <button type="submit" className="btn" aria-label="Tambah penanda">
              <Plus size={16} aria-hidden />
            </button>
          </form>
          <ul className="items">
            {scrim.marks.map((m) => {
              const href = vodAt(scrim.vod, m.time);
              return (
                <li key={m.id}>
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer">
                      <ExternalLink size={12} aria-hidden className="inline align-[-1px]" /> {m.time}
                    </a>
                  ) : (
                    <b>{m.time}</b>
                  )}
                  <span>{m.label}</span>
                  <button type="button" className="items__del" aria-label={`Hapus penanda ${m.time}`} onClick={() => save({ marks: scrim.marks.filter((x) => x.id !== m.id) })}>
                    <Trash2 size={14} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </main>
  );
}
