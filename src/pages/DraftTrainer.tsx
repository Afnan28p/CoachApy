import { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Side, Tier } from '../types';
import { SIDE_LABEL, TIERS, other } from '../types';
import type { AiLevel } from '../lib/aiDraft';
import { aiChoose, trainerAdvice } from '../lib/aiDraft';
import { TEMPLATES, deriveDraft, stepLabel } from '../lib/draft';
import { useHeroes, useModel } from '../lib/useGameData';
import { DraftBoard } from '../components/DraftBoard';
import { PageSkeleton } from '../components/Feedback';
import { HeroPicker } from '../components/HeroPicker';
import { ResultList } from '../components/ResultList';
import { Summary } from '../components/Summary';

const AI_DELAY_MS = 700;

export default function DraftTrainer() {
  const { heroes, error } = useHeroes();
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const [side, setSide] = useState<Side>('blue');
  const [level, setLevel] = useState<AiLevel>('hard');
  const [tier, setTier] = useState<Tier>('glory');
  const [source, setSource] = useState<'ranked' | 'pro'>('pro');
  const [hints, setHints] = useState(false);
  const [actions, setActions] = useState<number[]>([]);
  const [score, setScore] = useState<boolean[]>([]);

  const model = useModel({ source, tier, region: 'all' }, heroes);
  const view = useMemo(() => deriveDraft(templateId, actions), [templateId, actions]);
  const ai = other(side);
  const step = view.step;
  const aiTurn = step?.side === ai;
  const myPick = step?.side === side && step.type === 'pick';
  const advice = useMemo(() => (model && myPick ? trainerAdvice(model, view, side) : []), [model, view, side, myPick]);

  useEffect(() => {
    if (!model || !aiTurn || view.done) return;
    const t = setTimeout(() => setActions((a) => [...a, aiChoose(model, view, ai, level)]), AI_DELAY_MS);
    return () => clearTimeout(t);
  }, [model, view, ai, aiTurn, level]);

  const reset = () => {
    setActions([]);
    setScore([]);
  };
  const pick = (id: number) => {
    if (aiTurn || view.done || view.used.has(id)) return;
    if (myPick) setScore((s) => [...s, advice.some((a) => a.heroId === id)]);
    setActions((a) => [...a, id]);
  };

  if (error) return <main className="app"><p className="note">{error}</p></main>;
  if (!heroes || !model) return <PageSkeleton />;

  const started = actions.length > 0;
  const hits = score.filter(Boolean).length;

  return (
    <main className="app">
      <div className="top">
        <div>
          <h1>Latihan draft</h1>
          <p className="muted">Lawan AI yang memilih hero dengan model prediksi. Draft ini tidak disimpan.</p>
        </div>
      </div>

      <section className="card" aria-label="Pengaturan latihan">
        <div className="row row--wrap">
          <label className="field">
            <span>Format</span>
            <select value={templateId} disabled={started} onChange={(e) => setTemplateId(e.target.value)}>
              {TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Sisimu</span>
            <select value={side} disabled={started} onChange={(e) => setSide(e.target.value as Side)} aria-label="Sisimu">
              <option value="blue">Biru</option>
              <option value="red">Merah</option>
            </select>
          </label>
          <label className="field">
            <span>Tingkat AI</span>
            <select value={level} disabled={started} onChange={(e) => setLevel(e.target.value as AiLevel)} aria-label="Tingkat AI">
              <option value="hard">Sulit: selalu pilihan terbaik</option>
              <option value="easy">Mudah: bervariasi</option>
            </select>
          </label>
          <label className="field">
            <span>Statistik</span>
            <select value={source} disabled={started} onChange={(e) => setSource(e.target.value as 'ranked' | 'pro')}>
              <option value="pro">Pro MPL</option>
              <option value="ranked">Ranked</option>
            </select>
          </label>
          <label className="field">
            <span>Tier</span>
            <select value={tier} disabled={started} onChange={(e) => setTier(e.target.value as Tier)}>
              {TIERS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={hints} onChange={(e) => setHints(e.target.checked)} />
          <span>Tampilkan rekomendasi saat giliranku</span>
        </label>
      </section>

      <div className={`turn${view.done ? ' turn--done' : aiTurn ? ' turn--enemy' : ` turn--${side}`}`} role="status" aria-live="polite">
        <strong key={view.cursor}>
          {view.done ? 'Latihan selesai' : `${stepLabel(view, view.cursor)} · ${aiTurn ? 'AI berpikir' : 'giliranmu'}`}
        </strong>
        <button type="button" className="btn btn--ghost" onClick={reset} disabled={!started}>
          <RotateCcw size={16} aria-hidden />
          Ulangi
        </button>
      </div>

      <DraftBoard view={view} model={model} meSide={side} />

      {view.done ? (
        <>
          <section className="card stack" aria-label="Hasil latihan">
            <h3 className="side-h">Hasil latihan</h3>
            <p>
              <b className="result-big">
                {hits}/{score.length}
              </b>{' '}
              pick {SIDE_LABEL[side]} masuk 5 rekomendasi teratas saat giliranmu.
            </p>
            <p className="muted">Angka ini menunjukkan kesamaan dengan model, bukan kualitas draftmu. Pilihan di luar rekomendasi bisa saja lebih tepat untuk gaya tim.</p>
          </section>
          <Summary view={view} model={model} meSide={side} />
          <button type="button" className="btn btn--primary btn--block" onClick={reset}>
            Latihan lagi
          </button>
        </>
      ) : (
        <>
          <HeroPicker heroes={heroes} unavailable={view.used} freq={{}} hideFrequent disabled={aiTurn} onPick={pick} lanes={model.lanes} />
          {hints && myPick && <ResultList title="Rekomendasi untukmu" subtitle="Giliranmu · semua lane" items={advice} model={model} kind="score" highlight onPick={pick} />}
        </>
      )}
    </main>
  );
}
