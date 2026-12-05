import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileDown, Plus, Share2, Trash2 } from 'lucide-react';
import type { Hero, ProRegion, Tier } from '../types';
import { TIERS } from '../types';
import { fmtPct, predictPicks, recommendPicks, suggestBans } from '../lib/engine';
import type { Model } from '../lib/engine';
import { MAX_SHARE_CHARS, encodeShare, openPrintView, shareUrl } from '../lib/share';
import { useHeroes, useModel } from '../lib/useGameData';
import type { DraftPlan } from '../lib/workspace';
import { activeTeam, patchTeam, removePlan, updateWorkspace, upsertPlan, useWorkspace } from '../lib/workspace';
import { toast } from '../components/Feedback';
import { HeroAdd, HeroChips } from '../components/HeroChips';

const append = (list: number[], id: number) => (list.includes(id) ? list : [...list, id]);
const without = (list: number[], id: number) => list.filter((x) => x !== id);

function Suggest({ items, byId, onAdd }: { items: { id: number; note: string }[]; byId: Map<number, Hero>; onAdd: (id: number) => void }) {
  if (!items.length) return null;
  return (
    <div className="suggest">
      <span className="muted">Saran dari data:</span>
      {items.map((s) => (
        <button key={s.id} type="button" className="chip" title={s.note} onClick={() => onAdd(s.id)}>
          <Plus size={12} aria-hidden className="inline" /> {byId.get(s.id)?.name}
          <small className="suggest__note"> {s.note}</small>
        </button>
      ))}
    </div>
  );
}

/** Jawaban terbaik untuk satu hero lawan, dari matriks counter yang sama dengan Draft Assistant. */
function counterSuggestions(model: Model, enemy: number, skip: number[]) {
  return model.heroes
    .filter((h) => h.id !== enemy && !skip.includes(h.id))
    .map((h) => ({ id: h.id, adv: model.adv(h.id, enemy) }))
    .filter((x) => x.adv > 0)
    .sort((a, b) => b.adv - a.adv)
    .slice(0, 3)
    .map((x) => ({ id: x.id, note: `+${fmtPct(x.adv)}%` }));
}

export default function PlanEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const ws = useWorkspace();
  const team = activeTeam(ws);
  const plan = team?.plans.find((p) => p.id === id);
  const { heroes, byId } = useHeroes();
  const [source, setSource] = useState<'ranked' | 'pro'>('pro');
  const [region, setRegion] = useState<ProRegion>('all');
  const [tier, setTier] = useState<Tier>('glory');
  const [link, setLink] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const model = useModel({ source, tier, region }, heroes);

  const used = useMemo(() => new Set(plan ? [...plan.banTargets, ...plan.firstPicks] : []), [plan]);
  const suggestions = useMemo(() => {
    if (!model) return { bans: [], picks: [] };
    const base = { model, ourPicks: [], enemyPicks: [], unavailable: used };
    const bans = suggestBans(base).slice(0, 4).map((s) => ({ id: s.heroId, note: `contest ${fmtPct(model.contest(s.heroId), 0)}%` }));
    const predicted = predictPicks({ ...base, enemyPickNo: 1 });
    const picks = recommendPicks({ ...base, ourPickNo: 1, enemyRemaining: 5, lane: 'all', predicted })
      .items.slice(0, 4)
      .map((s) => ({ id: s.heroId, note: `win ${fmtPct(model.win(s.heroId), 0)}%` }));
    return { bans, picks };
  }, [model, used]);

  if (!team || !plan) {
    return (
      <main className="app">
        <p className="note">Draft plan tidak ditemukan di workspace ini.</p>
        <Link to="/tim" className="btn">
          Kembali ke workspace
        </Link>
      </main>
    );
  }

  const save = (patch: Partial<DraftPlan>) => updateWorkspace((s) => patchTeam(s, team.id, (t) => upsertPlan(t, { ...plan, ...patch })));
  const share = async () => {
    const url = shareUrl(await encodeShare({ kind: 'plan', plan, team: team.name }));
    if (url.length > MAX_SHARE_CHARS) return setNotice('Rencana terlalu besar untuk link.');
    setLink(url);
    await navigator.clipboard?.writeText(url).catch(() => {});
    toast('Link hanya-lihat disalin');
  };
  const remove = () => {
    if (!window.confirm(`Hapus draft plan ${plan.opponent}?`)) return;
    updateWorkspace((s) => patchTeam(s, team.id, (t) => removePlan(t, plan.id)));
    nav('/tim');
  };

  return (
    <main className="app">
      <div className="topbar">
        <Link to="/tim" className="btn btn--ghost" aria-label="Kembali ke workspace">
          <ArrowLeft size={16} aria-hidden />
        </Link>
        <input className="topbar__title" aria-label="Nama lawan" maxLength={120} value={plan.opponent} onChange={(e) => save({ opponent: e.target.value })} />
        <button type="button" className="btn" onClick={share}>
          <Share2 size={16} aria-hidden />
          Bagikan
        </button>
        <button type="button" className="btn" onClick={() => openPrintView({ kind: 'plan', plan, team: team.name })}>
          <FileDown size={16} aria-hidden />
          PDF
        </button>
        <button type="button" className="btn btn--ghost" aria-label="Hapus draft plan" onClick={remove}>
          <Trash2 size={16} aria-hidden />
        </button>
      </div>
      {notice && <p className="note">{notice}</p>}
      {link && (
        <div className="share-box">
          <span className="muted">Link hanya-lihat sudah disalin. Isi link adalah salinan saat ini.</span>
          <input readOnly value={link} aria-label="Link hanya-lihat" onFocus={(e) => e.target.select()} />
        </div>
      )}

      <section className="card stack">
        <h3 className="side-h">Sumber saran</h3>
        <div className="row row--wrap">
          <label className="field">
            <span>Statistik</span>
            <select value={source} onChange={(e) => setSource(e.target.value as 'ranked' | 'pro')}>
              <option value="pro">Pro MPL, musim terbaru</option>
              <option value="ranked">Ranked</option>
            </select>
          </label>
          {source === 'pro' && (
            <label className="field">
              <span>Region</span>
              <select value={region} onChange={(e) => setRegion(e.target.value as ProRegion)}>
                <option value="all">Semua (ID/PH/MY)</option>
                <option value="ID">Indonesia</option>
                <option value="PH">Filipina</option>
                <option value="MY">Malaysia</option>
              </select>
            </label>
          )}
          <label className="field">
            <span>{source === 'pro' ? 'Tier (counter)' : 'Tier'}</span>
            <select value={tier} onChange={(e) => setTier(e.target.value as Tier)}>
              {TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Sisi kita</span>
            <select value={plan.side} onChange={(e) => save({ side: e.target.value as DraftPlan['side'] })}>
              <option value="any">Belum tahu</option>
              <option value="blue">Biru</option>
              <option value="red">Merah</option>
            </select>
          </label>
        </div>
        <p className="muted">Saran bersifat umum dari statistik, bukan riwayat tim lawan ini. Data per tim menyusul di fitur Scouting.</p>
      </section>

      {heroes && (
        <div className="plan-grid">
          <section className="card stack" aria-label="Target ban">
            <h3 className="side-h">Target ban</h3>
            <HeroChips ids={plan.banTargets} byId={byId} onRemove={(x) => save({ banTargets: without(plan.banTargets, x) })} />
            <HeroAdd heroes={heroes} exclude={plan.banTargets} label="Tambah target ban" onAdd={(x) => save({ banTargets: append(plan.banTargets, x) })} />
            <Suggest items={suggestions.bans} byId={byId} onAdd={(x) => save({ banTargets: append(plan.banTargets, x) })} />
          </section>

          <section className="card stack" aria-label="First pick">
            <h3 className="side-h">First pick</h3>
            <HeroChips ids={plan.firstPicks} byId={byId} onRemove={(x) => save({ firstPicks: without(plan.firstPicks, x) })} />
            <HeroAdd heroes={heroes} exclude={plan.firstPicks} label="Tambah first pick" onAdd={(x) => save({ firstPicks: append(plan.firstPicks, x) })} />
            <Suggest items={suggestions.picks} byId={byId} onAdd={(x) => save({ firstPicks: append(plan.firstPicks, x) })} />
          </section>

          <section className="card stack plan-wide" aria-label="Counter cadangan">
            <h3 className="side-h">Counter cadangan</h3>
            {plan.counters.map((c) => {
              const setAnswers = (answers: number[]) => save({ counters: plan.counters.map((x) => (x.enemy === c.enemy ? { ...x, answers } : x)) });
              return (
                <div key={c.enemy} className="counter-row">
                  <div className="counter-row__head">
                    <span className="muted">Jika lawan pick</span>
                    <HeroChips ids={[c.enemy]} byId={byId} onRemove={() => save({ counters: plan.counters.filter((x) => x.enemy !== c.enemy) })} />
                  </div>
                  <HeroChips ids={c.answers} byId={byId} onRemove={(x) => setAnswers(without(c.answers, x))} />
                  <HeroAdd heroes={heroes} exclude={[c.enemy, ...c.answers]} label={`Jawaban untuk ${byId.get(c.enemy)?.name}`} onAdd={(x) => setAnswers(append(c.answers, x))} />
                  {model && <Suggest items={counterSuggestions(model, c.enemy, c.answers)} byId={byId} onAdd={(x) => setAnswers(append(c.answers, x))} />}
                </div>
              );
            })}
            <HeroAdd
              heroes={heroes}
              exclude={plan.counters.map((c) => c.enemy)}
              label="Tambah hero lawan yang diantisipasi"
              onAdd={(x) => save({ counters: [...plan.counters, { enemy: x, answers: [] }] })}
            />
          </section>

          <section className="card stack" aria-label="Catatan">
            <h3 className="side-h">Catatan</h3>
            <textarea className="input" rows={5} maxLength={3000} aria-label="Catatan rencana" value={plan.notes} onChange={(e) => save({ notes: e.target.value })} />
            <Link to="/draft" className="btn">
              Uji di Draft Assistant
            </Link>
          </section>

          <section className="card stack" aria-label="Papan terkait">
            <h3 className="side-h">Papan terkait</h3>
            {team.boards.length === 0 && <p className="muted">Belum ada papan di tim ini.</p>}
            {team.boards.map((b) => (
              <label key={b.id} className="check">
                <input
                  type="checkbox"
                  checked={plan.boardIds.includes(b.id)}
                  onChange={(e) => save({ boardIds: e.target.checked ? [...plan.boardIds, b.id] : plan.boardIds.filter((x) => x !== b.id) })}
                />
                <span>{b.title}</span>
              </label>
            ))}
          </section>
        </div>
      )}
    </main>
  );
}
