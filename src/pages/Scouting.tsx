import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import type { Hero } from '../types';
import { fmtPct } from '../lib/engine';
import { liquipediaUrl } from '../lib/pro';
import type { HeroCount, TeamProfile, TeamsFile } from '../lib/scouting';
import { SMALL_SAMPLE, topBans, topPicks, winRate } from '../lib/scouting';
import { useHeroes } from '../lib/useGameData';
import { activeTeam, newPlan, patchTeam, updateWorkspace, upsertPlan, useWorkspace } from '../lib/workspace';
import { HeroIcon } from '../components/HeroIcon';

const REGIONS = [
  { id: 'ID', label: 'Indonesia' },
  { id: 'PH', label: 'Filipina' },
  { id: 'MY', label: 'Malaysia' },
];
const pct = (x: number | null) => (x === null ? '—' : `${fmtPct(x, 0)}%`);
const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('id-ID', { dateStyle: 'medium' }) : '—');

function HeroList({ title, hint, items, byId, label }: { title: string; hint: string; items: HeroCount[]; byId: Map<number, Hero>; label: (x: HeroCount) => string }) {
  const max = Math.max(...items.map((i) => i.count), 1);
  return (
    <section className="card stack" aria-label={title}>
      <header>
        <h3 className="side-h">{title}</h3>
        <p className="muted">{hint}</p>
      </header>
      <ol className="stat-list">
        {items.map((x) => (
          <li key={x.id}>
            <HeroIcon hero={byId.get(x.id)} size={32} />
            <span className="stat-list__body">
              <span className="stat-list__top">
                <strong>{byId.get(x.id)?.name ?? `Hero ${x.id}`}</strong>
                <span className="stat-list__val">{label(x)}</span>
              </span>
              <span className="bar" aria-hidden>
                <span className="bar__fill" style={{ width: `${(x.count / max) * 100}%` }} />
              </span>
            </span>
          </li>
        ))}
      </ol>
      {items.length === 0 && <p className="muted">Belum ada data.</p>}
    </section>
  );
}

export default function Scouting() {
  const { byId } = useHeroes();
  const nav = useNavigate();
  const ws = useWorkspace();
  const space = activeTeam(ws);
  const [file, setFile] = useState<TeamsFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [region, setRegion] = useState('ID');
  const [season, setSeason] = useState<number | null>(null);
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`${import.meta.env.BASE_URL}data/pro/pro-teams.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? (r.json() as Promise<TeamsFile>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setFile(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const seasons = useMemo(() => [...new Set((file?.teams ?? []).filter((t) => t.region === region).map((t) => t.season))].sort((a, b) => b - a), [file, region]);
  const activeSeason = season !== null && seasons.includes(season) ? season : (seasons[0] ?? null);
  const teams = useMemo(() => (file?.teams ?? []).filter((t) => t.region === region && t.season === activeSeason), [file, region, activeSeason]);
  const team: TeamProfile | null = teams.find((t) => t.team === name) ?? teams[0] ?? null;

  const makePlan = () => {
    if (!space || !team) return;
    const plan = {
      ...newPlan(team.team),
      banTargets: topPicks(team, 3).map((x) => x.id),
      notes: `Dibuat dari scouting ${team.region} Season ${team.season}: ${team.games} game, data sampai ${fmtDate(team.lastDate)}.`,
    };
    updateWorkspace((s) => patchTeam(s, space.id, (t) => upsertPlan(t, plan)));
    nav(`/rencana/${plan.id}`);
  };

  const pages = (file?.pages ?? []).filter((p) => p.region === region && p.season === activeSeason);

  return (
    <main className="app">
      <div className="top">
        <div>
          <h1>Scouting lawan</h1>
          <p className="muted">Profil tim MPL dari data pick dan ban per game.</p>
        </div>
      </div>
      {failed && <p className="note">Data tim belum tersedia. Jalankan "npm run mpl" lalu muat ulang.</p>}

      <section className="card" aria-label="Pilih tim">
        <div className="row row--wrap">
          <label className="field">
            <span>Region</span>
            <select value={region} onChange={(e) => setRegion(e.target.value)}>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Musim</span>
            <select value={activeSeason ?? ''} onChange={(e) => setSeason(Number(e.target.value))}>
              {seasons.map((s) => (
                <option key={s} value={s}>
                  Season {s}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Tim</span>
            <select value={team?.team ?? ''} onChange={(e) => setName(e.target.value)} aria-label="Tim">
              {teams.map((t) => (
                <option key={t.team} value={t.team}>
                  {t.team}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {team && (
        <>
          <section className="stat-strip" aria-label="Ringkasan tim">
            <div>
              <b>
                {team.wins}-{team.games - team.wins}
              </b>
              <span>menang-kalah, {team.games} game</span>
            </div>
            <div>
              <b>{pct(winRate(team.games, team.wins))}</b>
              <span>win rate</span>
            </div>
            <div>
              <b className="text-primary-glow">{pct(winRate(team.blue[0], team.blue[1]))}</b>
              <span>sisi Biru ({team.blue[0]} game)</span>
            </div>
            <div>
              <b className="text-team-red">{pct(winRate(team.red[0], team.red[1]))}</b>
              <span>sisi Merah ({team.red[0]} game)</span>
            </div>
          </section>

          {team.games < SMALL_SAMPLE && <p className="note">Sampel kecil: hanya {team.games} game. Persentase bisa berubah banyak karena satu game.</p>}

          <div className="scout-grid">
            <HeroList
              title="Hero favorit"
              hint="Paling sering dipick tim ini"
              items={topPicks(team)}
              byId={byId}
              label={(x) => `${x.count} pick, ${x.wins} menang`}
            />
            <HeroList
              title="Ban yang sering dipakai"
              hint="Dibuat tim ini; porsi dari semua game"
              items={topBans(team.bans, team.games)}
              byId={byId}
              label={(x) => `${x.count}x, ${pct(x.rate)}`}
            />
            <HeroList
              title="Diban lawan"
              hint="Hero yang tidak dibiarkan lawan untuk tim ini"
              items={topBans(team.bannedBy, team.games)}
              byId={byId}
              label={(x) => `${x.count}x, ${pct(x.rate)}`}
            />
          </div>

          {space ? (
            <button type="button" className="btn btn--primary" onClick={makePlan}>
              <ClipboardList size={16} aria-hidden />
              Buat draft plan melawan {team.team}
            </button>
          ) : (
            <Link to="/tim" className="btn">
              Buat workspace untuk menyimpan rencana
            </Link>
          )}
          <p className="muted freshness">
            Data sampai {fmtDate(team.lastDate)}. Liquipedia tidak mencatat pemain per hero, jadi profil berhenti di tingkat tim.
          </p>
        </>
      )}

      <p className="muted freshness">
        Data pertandingan MPL dari Liquipedia, dilisensikan{' '}
        <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">
          CC BY-SA 3.0
        </a>
        .{' '}
        {pages.map((p, i) => (
          <span key={p.title}>
            {i > 0 && ', '}
            <a href={liquipediaUrl(p.title)} target="_blank" rel="noreferrer">
              {p.title.replace('MPL/', '')}
            </a>
          </span>
        ))}
      </p>
    </main>
  );
}
