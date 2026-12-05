import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileDown, Share2, Trash2 } from 'lucide-react';
import { MAX_SHARE_CHARS, encodeShare, openPrintView, shareUrl } from '../lib/share';
import { useHeroes } from '../lib/useGameData';
import type { PlayCategory, PlayEntry } from '../lib/workspace';
import { PLAY_CATEGORIES, activeTeam, patchTeam, removePlay, updateWorkspace, upsertPlay, useWorkspace } from '../lib/workspace';
import { toast } from '../components/Feedback';
import { HeroAdd, HeroChips } from '../components/HeroChips';

const toggle = (list: string[], id: string, on: boolean) => (on ? [...list, id] : list.filter((x) => x !== id));

export default function PlayEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const team = activeTeam(useWorkspace());
  const play = team?.playbook.find((p) => p.id === id);
  const { heroes, byId } = useHeroes();
  const [link, setLink] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!team || !play) {
    return (
      <main className="app">
        <p className="note">Strategi tidak ditemukan di workspace ini.</p>
        <Link to="/tim" className="btn">
          Kembali ke workspace
        </Link>
      </main>
    );
  }

  const save = (patch: Partial<PlayEntry>) => updateWorkspace((s) => patchTeam(s, team.id, (t) => upsertPlay(t, { ...play, ...patch })));
  const share = async () => {
    const url = shareUrl(await encodeShare({ kind: 'play', play, team: team.name }));
    if (url.length > MAX_SHARE_CHARS) return setNotice('Strategi terlalu besar untuk link.');
    setLink(url);
    await navigator.clipboard?.writeText(url).catch(() => {});
    toast('Link hanya-lihat disalin');
  };
  const remove = () => {
    if (!window.confirm(`Hapus strategi ${play.title}?`)) return;
    updateWorkspace((s) => patchTeam(s, team.id, (t) => removePlay(t, play.id)));
    nav('/tim');
  };

  return (
    <main className="app">
      <div className="topbar">
        <Link to="/tim" className="btn btn--ghost" aria-label="Kembali ke workspace">
          <ArrowLeft size={16} aria-hidden />
        </Link>
        <input className="topbar__title" aria-label="Judul strategi" maxLength={120} value={play.title} onChange={(e) => save({ title: e.target.value })} />
        <button type="button" className="btn" onClick={share}>
          <Share2 size={16} aria-hidden />
          Bagikan
        </button>
        <button type="button" className="btn" onClick={() => openPrintView({ kind: 'play', play, team: team.name })}>
          <FileDown size={16} aria-hidden />
          PDF
        </button>
        <button type="button" className="btn btn--ghost" aria-label="Hapus strategi" onClick={remove}>
          <Trash2 size={16} aria-hidden />
        </button>
      </div>
      {notice && <p className="note">{notice}</p>}
      {link && (
        <div className="share-box">
          <span className="muted">Link hanya-lihat sudah disalin. Papan dan draft plan terkait tidak ikut; bagikan terpisah.</span>
          <input readOnly value={link} aria-label="Link hanya-lihat" onFocus={(e) => e.target.select()} />
        </div>
      )}

      <div className="plan-grid">
        <section className="card stack" aria-label="Isi strategi">
          <label className="field">
            <span>Jenis</span>
            <select value={play.category} onChange={(e) => save({ category: e.target.value as PlayCategory })}>
              {PLAY_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Penjelasan</span>
            <textarea className="input" rows={7} maxLength={8000} aria-label="Penjelasan strategi" value={play.text} onChange={(e) => save({ text: e.target.value })} />
          </label>
        </section>
        <div className="stack">
          <section className="card stack" aria-label="Komposisi hero">
            <h3 className="side-h">Hero inti</h3>
            <HeroChips ids={play.heroes} byId={byId} onRemove={(x) => save({ heroes: play.heroes.filter((h) => h !== x) })} />
            {heroes && <HeroAdd heroes={heroes} exclude={play.heroes} label="Tambah hero" onAdd={(x) => save({ heroes: [...play.heroes, x] })} />}
          </section>
          <section className="card stack" aria-label="Materi terkait">
            <h3 className="side-h">Materi terkait</h3>
            {team.boards.length + team.plans.length === 0 && <p className="muted">Belum ada papan atau draft plan di tim ini.</p>}
            {team.boards.map((b) => (
              <label key={b.id} className="check">
                <input type="checkbox" checked={play.boardIds.includes(b.id)} onChange={(e) => save({ boardIds: toggle(play.boardIds, b.id, e.target.checked) })} />
                <span>Papan: {b.title}</span>
              </label>
            ))}
            {team.plans.map((p) => (
              <label key={p.id} className="check">
                <input type="checkbox" checked={play.planIds.includes(p.id)} onChange={(e) => save({ planIds: toggle(play.planIds, p.id, e.target.checked) })} />
                <span>Draft plan: {p.opponent}</span>
              </label>
            ))}
          </section>
        </div>
      </div>
    </main>
  );
}
