import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { playerSummary } from '../lib/playerStats';
import { useHeroes } from '../lib/useGameData';
import { activeTeam, useWorkspace } from '../lib/workspace';
import { HeroIcon } from '../components/HeroIcon';
import { TrendChart } from '../components/TrendChart';

const RESULT = { win: 'Menang', loss: 'Kalah', draw: 'Seri' };
const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });

export default function PlayerStats() {
  const team = activeTeam(useWorkspace());
  const { byId } = useHeroes();
  const [pick, setPick] = useState<string | null>(null);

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
  const member = team.members.find((m) => m.id === pick) ?? team.members[0];
  const s = member ? playerSummary(team, member.id) : null;
  const heroName = (id?: number) => (id === undefined ? '—' : (byId.get(id)?.name ?? `Hero ${id}`));

  return (
    <main className="app">
      <div className="topbar">
        <Link to="/tim" className="btn btn--ghost" aria-label="Kembali ke workspace">
          <ArrowLeft size={16} aria-hidden />
        </Link>
        <h1 className="topbar__heading">Statistik pemain</h1>
      </div>
      {!member && <p className="note">Belum ada anggota di tim ini.</p>}
      {member && s && (
        <>
          <label className="field">
            <span>Pemain</span>
            <select value={member.id} onChange={(e) => setPick(e.target.value)} aria-label="Pemain">
              {team.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          {s.scrims === 0 ? (
            <p className="note">Belum ada data. Isi hero dan K/D/A pemain ini di catatan scrim.</p>
          ) : (
            <>
              <section className="stat-strip" aria-label="Ringkasan pemain">
                <div>
                  <b>{s.scrims}</b>
                  <span>scrim tercatat</span>
                </div>
                <div>
                  <b>
                    {s.wins}-{s.losses}
                    {s.draws ? `-${s.draws}` : ''}
                  </b>
                  <span>menang-kalah{s.draws ? '-seri' : ''}</span>
                </div>
                <div>
                  <b>{s.kda === null ? '—' : fmt(s.kda)}</b>
                  <span>KDA keseluruhan</span>
                </div>
                <div>
                  <b>
                    {fmt(s.avg.k)}/{fmt(s.avg.d)}/{fmt(s.avg.a)}
                  </b>
                  <span>rata-rata K/D/A per scrim</span>
                </div>
              </section>

              <section className="card stack" aria-label="Tren KDA">
                <header>
                  <h3 className="side-h">Tren KDA per scrim</h3>
                  <p className="muted">(Kill + Assist) dibagi Death, dari catatan coach.</p>
                </header>
                <TrendChart points={s.trend} heroName={heroName} />
                {s.scrims < 3 && <p className="muted">Tren baru berarti setelah beberapa scrim.</p>}
                <details>
                  <summary className="muted cursor-pointer">Lihat sebagai tabel</summary>
                  <div className="table-wrap">
                    <table className="mu">
                      <thead>
                        <tr>
                          <th>Tanggal</th>
                          <th>Lawan</th>
                          <th>Hasil</th>
                          <th>Hero</th>
                          <th>K/D/A</th>
                          <th>KDA</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.trend.map((p) => (
                          <tr key={p.scrimId}>
                            <td>{p.date}</td>
                            <td>
                              <Link to={`/scrim/${p.scrimId}`}>{p.opponent}</Link>
                            </td>
                            <td>{RESULT[p.result]}</td>
                            <td>{heroName(p.hero)}</td>
                            <td>
                              {p.k}/{p.d}/{p.a}
                            </td>
                            <td>{fmt(p.kda)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </section>

              <section className="card stack" aria-label="Hero yang dipakai">
                <h3 className="side-h">Hero yang dipakai</h3>
                {s.heroes.length === 0 && <p className="muted">Hero belum diisi di catatan scrim.</p>}
                <ol className="stat-list">
                  {s.heroes.map((h) => (
                    <li key={h.hero}>
                      <HeroIcon hero={byId.get(h.hero)} size={32} />
                      <span className="stat-list__body">
                        <span className="stat-list__top">
                          <strong>{heroName(h.hero)}</strong>
                          <span className="stat-list__val">
                            {h.scrims} scrim, {h.wins} menang
                          </span>
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
        </>
      )}
    </main>
  );
}
