import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';
import { useHeroes } from '../lib/useGameData';
import type { Comfort, PoolHero } from '../lib/workspace';
import { COMFORT_LABEL, activeTeam, patchTeam, setPool, updateWorkspace, useWorkspace } from '../lib/workspace';
import { HeroAdd } from '../components/HeroChips';
import { HeroIcon } from '../components/HeroIcon';

const LEVELS: Comfort[] = [3, 2, 1];

export default function PlayerPool() {
  const { id } = useParams();
  const team = activeTeam(useWorkspace());
  const member = team?.members.find((m) => m.id === id);
  const { heroes, byId } = useHeroes();

  if (!team || !member) {
    return (
      <main className="app">
        <p className="note">Anggota tidak ditemukan di workspace ini.</p>
        <Link to="/tim" className="btn">
          Kembali ke workspace
        </Link>
      </main>
    );
  }

  const save = (pool: PoolHero[]) => updateWorkspace((s) => patchTeam(s, team.id, (t) => setPool(t, member.id, pool)));

  return (
    <main className="app">
      <div className="topbar">
        <Link to="/tim" className="btn btn--ghost" aria-label="Kembali ke workspace">
          <ArrowLeft size={16} aria-hidden />
        </Link>
        <h1 className="topbar__heading">Hero pool {member.name}</h1>
      </div>

      <section className="card stack" aria-label="Tambah hero">
        {heroes && (
          <HeroAdd heroes={heroes} exclude={member.pool.map((p) => p.hero)} label="Tambah hero ke pool" onAdd={(hero) => save([...member.pool, { hero, comfort: 2 }])} />
        )}
        <p className="muted">Hero baru masuk ke "Nyaman". Ubah tingkatnya dari daftar di bawah.</p>
      </section>

      <div className="scout-grid">
        {LEVELS.map((level) => {
          const list = member.pool.filter((p) => p.comfort === level);
          return (
            <section key={level} className="card stack" aria-label={COMFORT_LABEL[level]}>
              <h3 className="side-h">
                {COMFORT_LABEL[level]} ({list.length})
              </h3>
              {list.length === 0 && <p className="muted">Belum ada.</p>}
              <ul className="items">
                {list.map((p) => {
                  const h = byId.get(p.hero);
                  return (
                    <li key={p.hero}>
                      <HeroIcon hero={h} size={28} />
                      <span>{h?.name ?? `Hero ${p.hero}`}</span>
                      <select
                        className="pool-level"
                        aria-label={`Tingkat ${h?.name}`}
                        value={p.comfort}
                        onChange={(e) => save(member.pool.map((x) => (x.hero === p.hero ? { ...x, comfort: Number(e.target.value) as Comfort } : x)))}
                      >
                        {LEVELS.map((l) => (
                          <option key={l} value={l}>
                            {COMFORT_LABEL[l]}
                          </option>
                        ))}
                      </select>
                      <button type="button" className="items__del" aria-label={`Hapus ${h?.name}`} onClick={() => save(member.pool.filter((x) => x.hero !== p.hero))}>
                        <X size={14} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </main>
  );
}
