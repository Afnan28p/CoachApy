import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { newBoard } from '../lib/board';
import { activeTeam, addTeam, updateWorkspace, upsertBoard, useWorkspace } from '../lib/workspace';

const DEFAULT_TEAM = 'Tim saya';
const fmt = (ts: number) => new Date(ts).toLocaleDateString('id-ID', { dateStyle: 'medium' });

/** Pintu masuk papan simulasi. Belum punya tim bukan penghalang: tim bawaan dibuat otomatis. */
export default function BoardList() {
  const ws = useWorkspace();
  const team = activeTeam(ws);
  const nav = useNavigate();
  const [title, setTitle] = useState('');

  const create = (e: FormEvent) => {
    e.preventDefault();
    const board = newBoard(title.trim() || 'Papan baru');
    updateWorkspace((s) => {
      const base = activeTeam(s) ? s : addTeam(s, DEFAULT_TEAM);
      const target = activeTeam(base)!;
      return { ...base, teams: base.teams.map((t) => (t.id === target.id ? upsertBoard(t, board) : t)) };
    });
    nav(`/papan/${board.id}`);
  };

  return (
    <main className="app">
      <div className="top">
        <div>
          <h1>Papan simulasi</h1>
          <p className="muted">Taruh hero di peta, gambar rotasi, lalu putar langkah demi langkah.</p>
        </div>
      </div>

      <section className="card stack" aria-label="Buat papan">
        <form className="row" onSubmit={create}>
          <input className="input" placeholder="Judul papan, mis. Setup Turtle" aria-label="Judul papan baru" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
          <button type="submit" className="btn btn--primary">
            <Plus size={16} aria-hidden />
            Buat papan
          </button>
        </form>
      </section>

      {team && team.boards.length > 0 && (
        <section className="card stack" aria-label="Daftar papan">
          <h3 className="side-h">Papan {team.name}</h3>
          <ul className="items">
            {team.boards.map((b) => (
              <li key={b.id}>
                <Link to={`/papan/${b.id}`}>{b.title}</Link>
                <small className="muted">
                  {b.frames.length} frame, {b.tokens.length} token · {fmt(b.updatedAt)}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
