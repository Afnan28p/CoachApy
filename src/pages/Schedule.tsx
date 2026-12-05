import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarPlus, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { toast } from '../components/Feedback';
import { downloadBlob, safeFileName } from '../lib/exportImage';
import { buildIcs } from '../lib/ics';
import type { EventType } from '../lib/workspace';
import { EVENT_TYPES, activeTeam, calendarCells, localDate, newEvent, patchTeam, removeEvent, updateWorkspace, upsertEvent, useWorkspace } from '../lib/workspace';

const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const typeLabel = (t: EventType) => EVENT_TYPES.find((x) => x.id === t)?.label ?? t;
const longDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export default function Schedule() {
  const team = activeTeam(useWorkspace());
  const today = localDate();
  const [month, setMonth] = useState(() => {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() };
  });
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('19:00');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<EventType>('scrim');
  const cells = useMemo(() => calendarCells(month.y, month.m), [month]);

  if (!team) {
    return (
      <main className="app">
        <p className="note">Buat tim dulu di workspace.</p>
        <Link to="/tim" className="btn">
          Ke workspace
        </Link>
      </main>
    );
  }

  const sorted = [...team.events].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const upcoming = sorted.filter((e) => e.date >= today);
  const past = sorted.filter((e) => e.date < today).reverse();
  const byDate = new Map<string, number>();
  team.events.forEach((e) => byDate.set(e.date, (byDate.get(e.date) ?? 0) + 1));

  const shift = (d: number) => setMonth(({ y, m }) => (m + d < 0 ? { y: y - 1, m: 11 } : m + d > 11 ? { y: y + 1, m: 0 } : { y, m: m + d }));
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    const ev = newEvent(title.trim(), date, time, type);
    updateWorkspace((s) => patchTeam(s, team.id, (t) => upsertEvent(t, ev)));
    setTitle('');
    toast('Agenda disimpan');
  };
  const exportIcs = () => {
    downloadBlob(new Blob([buildIcs(team.name, upcoming)], { type: 'text/calendar' }), `jadwal-${safeFileName(team.name)}.ics`);
    toast('Kalender diunduh');
  };
  const row = (e: (typeof sorted)[number]) => (
    <li key={e.id}>
      <span className="sched-date">
        {longDate(e.date)}
        {e.time ? `, ${e.time}` : ''}
      </span>
      <span>{e.title}</span>
      <small className="muted">{typeLabel(e.type)}</small>
      <button
        type="button"
        className="items__del"
        aria-label={`Hapus ${e.title}`}
        onClick={() => updateWorkspace((s) => patchTeam(s, team.id, (t) => removeEvent(t, e.id)))}
      >
        <Trash2 size={14} aria-hidden />
      </button>
    </li>
  );

  return (
    <main className="app">
      <div className="topbar">
        <Link to="/tim" className="btn btn--ghost" aria-label="Kembali ke workspace">
          <ArrowLeft size={16} aria-hidden />
        </Link>
        <h1 className="topbar__heading">Jadwal {team.name}</h1>
        <button type="button" className="btn" onClick={exportIcs} disabled={upcoming.length === 0}>
          <CalendarPlus size={16} aria-hidden />
          Unduh kalender
        </button>
      </div>

      <div className="plan-grid">
        <section className="card stack" aria-label="Kalender">
          <div className="row row--center">
            <button type="button" className="btn btn--ghost" aria-label="Bulan sebelumnya" onClick={() => shift(-1)}>
              <ChevronLeft size={16} aria-hidden />
            </button>
            <h3 className="side-h">{new Date(month.y, month.m, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</h3>
            <button type="button" className="btn btn--ghost" aria-label="Bulan berikutnya" onClick={() => shift(1)}>
              <ChevronRight size={16} aria-hidden />
            </button>
          </div>
          <div className="cal">
            {DAYS.map((d) => (
              <span key={d} className="cal__head">
                {d}
              </span>
            ))}
            {cells.map((c, i) =>
              c ? (
                <button
                  key={c}
                  type="button"
                  className={`cal__day${c === date ? ' cal__day--on' : ''}${c === today ? ' cal__day--today' : ''}`}
                  aria-label={`${longDate(c)}${byDate.get(c) ? `, ${byDate.get(c)} agenda` : ''}`}
                  aria-pressed={c === date}
                  onClick={() => setDate(c)}
                >
                  {Number(c.slice(8))}
                  {byDate.has(c) && <i aria-hidden />}
                </button>
              ) : (
                <span key={`e${i}`} />
              ),
            )}
          </div>
        </section>

        <section className="card stack" aria-label="Tambah agenda">
          <h3 className="side-h">Tambah agenda</h3>
          <form className="stack" onSubmit={add}>
            <input className="input" placeholder="Judul, mis. Scrim vs Tim Sebelah" aria-label="Judul agenda" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
            <div className="row row--wrap">
              <label className="field">
                <span>Tanggal</span>
                <input className="input" type="date" aria-label="Tanggal agenda" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              <label className="field">
                <span>Jam</span>
                <input className="input" type="time" aria-label="Jam agenda" value={time} onChange={(e) => setTime(e.target.value)} />
              </label>
              <label className="field">
                <span>Jenis</span>
                <select value={type} aria-label="Jenis agenda" onChange={(e) => setType(e.target.value as EventType)}>
                  {EVENT_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button type="submit" className="btn btn--primary">
              <Plus size={16} aria-hidden />
              Simpan agenda
            </button>
          </form>
          <p className="muted">Pengingat dikirim oleh aplikasi kalender: unduh kalender, lalu impor di HP tiap pemain. Alarm berbunyi 1 jam sebelum agenda.</p>
        </section>

        <section className="card stack plan-wide" aria-label="Agenda mendatang">
          <h3 className="side-h">Agenda mendatang</h3>
          {upcoming.length === 0 && <p className="muted">Belum ada agenda.</p>}
          <ul className="items">{upcoming.map(row)}</ul>
          {past.length > 0 && (
            <details>
              <summary className="muted cursor-pointer">Sudah lewat ({past.length})</summary>
              <ul className="items">{past.map(row)}</ul>
            </details>
          )}
        </section>
      </div>
    </main>
  );
}
