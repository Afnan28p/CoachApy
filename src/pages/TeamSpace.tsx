import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarDays, Crosshair, Download, LineChart, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from '../components/Feedback';
import { KEYS, load, save } from '../lib/storage';
import type { MemberRole, TeamSpace as Team } from '../lib/workspace';
import {
  MEMBER_ROLES,
  PLAY_CATEGORIES,
  activeTeam,
  addMember,
  addTeam,
  createBoardIn,
  exportTeam,
  importTeam,
  localDate,
  newPlan,
  newPlay,
  newScrim,
  patchTeam,
  removeBoard,
  removeMember,
  removeTeam,
  teamPoolIds,
  updateWorkspace,
  upsertPlan,
  upsertPlay,
  upsertScrim,
  useSaveFailed,
  useWorkspace,
} from '../lib/workspace';

/** Bagian yang dituju menu navbar: nilai ?bagian= ke label section. */
const SECTIONS: Record<string, string> = { rencana: 'Draft plan', playbook: 'Playbook', scrim: 'Catatan scrim', anggota: 'Anggota' };

const RESULT_LABEL = { win: 'Menang', loss: 'Kalah', draw: 'Seri' };
const roleLabel = (r: MemberRole) => MEMBER_ROLES.find((x) => x.id === r)?.label ?? r;
const fmt = (ts: number) => new Date(ts).toLocaleDateString('id-ID', { dateStyle: 'medium' });

function NameForm({ placeholder, button, onSubmit }: { placeholder: string; button: string; onSubmit: (name: string) => void }) {
  const [v, setV] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!v.trim()) return;
    onSubmit(v.trim());
    setV('');
  };
  return (
    <form className="row" onSubmit={submit}>
      <input className="input" placeholder={placeholder} aria-label={placeholder} maxLength={80} value={v} onChange={(e) => setV(e.target.value)} />
      <button type="submit" className="btn">
        <Plus size={16} aria-hidden />
        {button}
      </button>
    </form>
  );
}

function download(team: Team) {
  const url = URL.createObjectURL(new Blob([exportTeam(team)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `coach-apy-${team.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Cadangan tim diunduh');
}

export default function TeamSpacePage() {
  const ws = useWorkspace();
  const saveFailed = useSaveFailed();
  const nav = useNavigate();
  const team = activeTeam(ws);
  const [role, setRole] = useState<MemberRole>('player');
  const [importError, setImportError] = useState<string | null>(null);
  const [applied, setApplied] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [params] = useSearchParams();
  const target = SECTIONS[params.get('bagian') ?? ''];
  const hasTeam = !!team;
  useEffect(() => {
    if (!target || !hasTeam) return;
    const el = document.querySelector(`section[aria-label="${target}"]`);
    el?.setAttribute('data-target', '');
    el?.scrollIntoView({ block: 'start' });
    return () => el?.removeAttribute('data-target');
  }, [target, hasTeam]);

  const edit = (fn: (t: Team) => Team) => team && updateWorkspace((s) => patchTeam(s, team.id, fn));

  const onImport = async (file?: File) => {
    if (!file) return;
    try {
      const text = await file.text();
      updateWorkspace((s) => importTeam(s, text));
      setImportError(null);
    } catch (e) {
      setImportError((e as Error).message);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  /** Memakai fitur hero pool Draft Assistant yang sudah ada, jadi logikanya tidak berubah. */
  const applyPool = () => {
    if (!team) return;
    const ids = teamPoolIds(team);
    const current = load<number[]>(KEYS.pool, []);
    if (current.length && !window.confirm(`Ganti hero pool Draft Assistant (${current.length} hero) dengan pool tim (${ids.length} hero)?`)) return;
    save(KEYS.pool, ids);
    save(KEYS.settings, { ...load<object>(KEYS.settings, {}), limitPool: true });
    setApplied(ids.length);
    toast('Hero pool dipakai di Draft Assistant');
  };

  const importButton = (
    <>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Berkas cadangan tim" onChange={(e) => onImport(e.target.files?.[0])} />
      <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
        <Upload size={16} aria-hidden />
        Pulihkan cadangan
      </button>
    </>
  );

  return (
    <main className="app">
      <div className="top">
        <div>
          <h1>Workspace tim</h1>
          <p className="muted">Papan dan draft plan tersimpan di browser ini. Unduh cadangan untuk memindahkannya ke perangkat lain.</p>
        </div>
      </div>
      {saveFailed && <p className="note">Penyimpanan browser penuh, perubahan terakhir belum tersimpan. Unduh cadangan tim sekarang.</p>}
      {importError && <p className="note">{importError}</p>}

      {!team ? (
        <section className="card stack" aria-label="Buat tim">
          <h3 className="side-h">Buat tim pertamamu</h3>
          {target ? (
            <p className="note">Buat tim dulu, setelah itu {target} tersedia di halaman ini.</p>
          ) : (
            <p className="muted">Workspace menyimpan draft plan, playbook, catatan scrim, jadwal, dan statistik pemain per tim.</p>
          )}
          <NameForm placeholder="Nama tim" button="Buat tim" onSubmit={(n) => updateWorkspace((s) => addTeam(s, n))} />
          <div>{importButton}</div>
        </section>
      ) : (
        <>
          <section className="card stack" aria-label="Tim">
            <div className="row row--wrap row--center">
              <label className="field">
                <span>Tim aktif</span>
                <select value={team.id} onChange={(e) => updateWorkspace((s) => ({ ...s, activeTeamId: e.target.value }))}>
                  {ws.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn" onClick={() => download(team)}>
                <Download size={16} aria-hidden />
                Unduh cadangan
              </button>
              {importButton}
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => window.confirm(`Hapus tim ${team.name} beserta semua papan dan rencananya?`) && updateWorkspace((s) => removeTeam(s, team.id))}
              >
                <Trash2 size={16} aria-hidden />
                Hapus tim
              </button>
            </div>
            <NameForm placeholder="Nama tim baru" button="Tim baru" onSubmit={(n) => updateWorkspace((s) => addTeam(s, n))} />
            <div className="row row--wrap">
              <Link to="/jadwal" className="btn">
                <CalendarDays size={16} aria-hidden />
                Jadwal ({team.events.length})
              </Link>
              <Link to="/statistik" className="btn">
                <LineChart size={16} aria-hidden />
                Statistik pemain
              </Link>
            </div>
          </section>

          <div className="plan-grid">
            <section className="card stack" aria-label="Draft plan">
              <h3 className="side-h">Draft plan per lawan</h3>
              <NameForm
                placeholder="Nama lawan"
                button="Buat rencana"
                onSubmit={(n) => {
                  const p = newPlan(n);
                  edit((t) => upsertPlan(t, p));
                  nav(`/rencana/${p.id}`);
                }}
              />
              <ul className="items">
                {team.plans.map((p) => (
                  <li key={p.id}>
                    <Link to={`/rencana/${p.id}`}>{p.opponent}</Link>
                    <small className="muted">
                      {p.banTargets.length} ban, {p.firstPicks.length} first pick, {p.counters.length} counter · {fmt(p.updatedAt)}
                    </small>
                  </li>
                ))}
              </ul>
              {team.plans.length === 0 && <p className="muted">Belum ada rencana.</p>}
            </section>

            <section className="card stack" aria-label="Papan simulasi">
              <h3 className="side-h">Papan simulasi</h3>
              <NameForm
                placeholder="Judul papan, mis. Setup Turtle"
                button="Buat papan"
                onSubmit={(n) => {
                  const { team: next, board } = createBoardIn(team, n);
                  edit(() => next);
                  nav(`/papan/${board.id}`);
                }}
              />
              <ul className="items">
                {team.boards.map((b) => (
                  <li key={b.id}>
                    <Link to={`/papan/${b.id}`}>{b.title}</Link>
                    <small className="muted">
                      {b.frames.length} frame · {fmt(b.updatedAt)}
                    </small>
                    <button
                      type="button"
                      className="items__del"
                      aria-label={`Hapus papan ${b.title}`}
                      onClick={() => window.confirm(`Hapus papan ${b.title}?`) && edit((t) => removeBoard(t, b.id))}
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              {team.boards.length === 0 && <p className="muted">Belum ada papan.</p>}
            </section>

            <section className="card stack" aria-label="Playbook">
              <h3 className="side-h">Playbook</h3>
              <NameForm
                placeholder="Judul strategi"
                button="Buat strategi"
                onSubmit={(n) => {
                  const p = newPlay(n);
                  edit((t) => upsertPlay(t, p));
                  nav(`/playbook/${p.id}`);
                }}
              />
              <ul className="items">
                {team.playbook.map((p) => (
                  <li key={p.id}>
                    <Link to={`/playbook/${p.id}`}>{p.title}</Link>
                    <small className="muted">
                      {PLAY_CATEGORIES.find((c) => c.id === p.category)?.label} · {p.boardIds.length + p.planIds.length} materi terkait
                    </small>
                  </li>
                ))}
              </ul>
              {team.playbook.length === 0 && <p className="muted">Belum ada strategi.</p>}
            </section>

            <section className="card stack" aria-label="Catatan scrim">
              <h3 className="side-h">Catatan scrim</h3>
              <NameForm
                placeholder="Lawan scrim"
                button="Catat scrim"
                onSubmit={(n) => {
                  const s = newScrim(n, localDate());
                  edit((t) => upsertScrim(t, s));
                  nav(`/scrim/${s.id}`);
                }}
              />
              <ul className="items">
                {[...team.scrims]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((s) => (
                    <li key={s.id}>
                      <Link to={`/scrim/${s.id}`}>{s.opponent}</Link>
                      <small className="muted">
                        {RESULT_LABEL[s.result]}
                        {s.score ? ` ${s.score}` : ''} · {s.date}
                      </small>
                    </li>
                  ))}
              </ul>
              {team.scrims.length === 0 && <p className="muted">Belum ada catatan.</p>}
            </section>

            <section className="card stack plan-wide" aria-label="Anggota">
              <h3 className="side-h">Anggota</h3>
              <div className="row row--wrap">
                <label className="field">
                  <span>Peran</span>
                  <select value={role} onChange={(e) => setRole(e.target.value as MemberRole)}>
                    {MEMBER_ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grow">
                  <NameForm placeholder="Nama anggota" button="Tambah" onSubmit={(n) => edit((t) => addMember(t, n, role))} />
                </div>
              </div>
              <ul className="items">
                {team.members.map((m) => (
                  <li key={m.id}>
                    <span>{m.name}</span>
                    <small className="muted">{roleLabel(m.role)}</small>
                    <Link to={`/pemain/${m.id}`} className="items__link">
                      Hero pool ({m.pool.length})
                    </Link>
                    <button type="button" className="items__del" aria-label={`Hapus ${m.name}`} onClick={() => edit((t) => removeMember(t, m.id))}>
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="row row--wrap row--center">
                <button type="button" className="btn" disabled={teamPoolIds(team).length === 0} onClick={applyPool}>
                  <Crosshair size={16} aria-hidden />
                  Pakai pool tim di Draft Assistant
                </button>
                {applied !== null && <span className="muted">{applied} hero dipakai. Rekomendasi kini dibatasi ke pool ini; matikan di pengaturan draft.</span>}
              </div>
              <p className="muted">Peran masih berupa catatan: belum ada akun dan undangan, jadi siapa pun yang memakai browser ini bisa mengedit. Bagikan materi ke pemain lewat link hanya-lihat.</p>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
