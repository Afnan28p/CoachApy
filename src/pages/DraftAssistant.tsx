import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, History, RotateCcw, Undo2 } from 'lucide-react';
import type { Hero, Lane, Manifest, ProFile, Scored, Side, Snapshot, Tier } from '../types';
import { SIDE_LABEL, other } from '../types';
import { loadHeroLanes, loadHeroes, loadManifest, loadProStats, loadSnapshot, pickDefaultTier } from '../lib/data';
import type { HeroLanesFile } from '../lib/lanes';
import { buildProfile, loadOverrides, validLanes } from '../lib/lanes';
import { aggregatePro, banDataNote, liquipediaUrl } from '../lib/pro';
import { deriveDraft, getTemplate, nextPickIndex, remainingPicks, stepLabel, TEMPLATES } from '../lib/draft';
import { Model, predictPicks, recommendPicks, suggestBans } from '../lib/engine';
import type { PriorityInfo } from '../lib/engine';
import { KEYS, load, save } from '../lib/storage';
import type { HistoryItem } from '../lib/storage';
import { DraftBoard } from '../components/DraftBoard';
import { HeroPicker } from '../components/HeroPicker';
import { ResultList } from '../components/ResultList';
import { PriorityBanner } from '../components/PriorityBanner';
import { PageSkeleton } from '../components/Feedback';
import { Summary } from '../components/Summary';
import { SetupPanel } from '../components/SetupPanel';
import type { Settings } from '../components/SetupPanel';
import { HistoryDialog, PoolDialog } from '../components/Dialogs';

const DEFAULT_SETTINGS: Settings = {
  templateId: TEMPLATES[0].id,
  tier: 'mythic',
  days: 7,
  side: 'blue',
  lane: 'all',
  mode: 'live',
  limitPool: false,
  statSource: 'ranked',
  proRegion: 'all',
  proSeason: 'latest',
};

const STALE_DAYS = 3;
const LANE_CHOICE_KEY = 'da:lane-choice';

function initialState() {
  const settings = { ...DEFAULT_SETTINGS, ...load<Partial<Settings>>(KEYS.settings, {}) };
  if (!TEMPLATES.some((t) => t.id === settings.templateId)) settings.templateId = TEMPLATES[0].id;
  const draft = load<{ templateId: string; actions: number[] } | null>(KEYS.draft, null);
  const actions = draft && draft.templateId === settings.templateId ? draft.actions : [];
  return { settings, actions };
}

const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export default function DraftAssistant() {
  const [init] = useState(initialState);
  const [settings, setSettings] = useState<Settings>(init.settings);
  const [actions, setActions] = useState<number[]>(init.actions);
  const [boot, setBoot] = useState<{ heroes: Hero[]; manifest: Manifest; stale: boolean; laneFile: HeroLanesFile | null } | null>(null);
  const [laneChoice, setLaneChoice] = useState<Record<string, Lane>>(() => load(LANE_CHOICE_KEY, {}));
  const [snap, setSnap] = useState<{ snapshot: Snapshot; stale: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [proFile, setProFile] = useState<ProFile | null>(null);
  const [proError, setProError] = useState<string | null>(null);
  const [freq, setFreq] = useState<Record<string, number>>(() => load(KEYS.freq, {}));
  const [pool, setPool] = useState<Set<number>>(() => new Set(load<number[]>(KEYS.pool, [])));
  const [history, setHistory] = useState<HistoryItem[]>(() => load(KEYS.history, []));
  const [dialog, setDialog] = useState<'pool' | 'history' | null>(null);
  const savedFor = useRef<string | null>(null);

  /* ---------- muat katalog + manifest ---------- */
  useEffect(() => {
    let alive = true;
    Promise.all([loadManifest(), loadHeroes(), loadHeroLanes().catch(() => null)])
      .then(([m, h, l]) => {
        if (!alive) return;
        setBoot({ heroes: h.data.heroes, manifest: m.data, stale: m.stale || h.stale, laneFile: l?.data ?? null });
      })
      .catch((e: Error) => alive && setError(`Gagal memuat data hero: ${e.message}`));
    return () => {
      alive = false;
    };
  }, []);

  /* pastikan tier/rentang valid terhadap manifest */
  useEffect(() => {
    if (!boot) return;
    const tiers = [...new Set(boot.manifest.snapshots.map((s) => s.rank))] as Tier[];
    if (!tiers.length) return;
    let tier = settings.tier;
    if (!tiers.includes(tier)) tier = pickDefaultTier(tiers);
    const days = boot.manifest.snapshots.filter((s) => s.rank === tier).map((s) => s.days);
    const d = days.includes(settings.days) ? settings.days : days[0];
    if (tier !== settings.tier || d !== settings.days) setSettings((s) => ({ ...s, tier, days: d }));
  }, [boot, settings.tier, settings.days]);

  /* ---------- muat snapshot sesuai tier/rentang ---------- */
  useEffect(() => {
    if (!boot) return;
    const entry = boot.manifest.snapshots.find((s) => s.rank === settings.tier && s.days === settings.days);
    if (!entry) return;
    let alive = true;
    loadSnapshot(entry.file)
      .then((r) => alive && (setSnap({ snapshot: r.data, stale: r.stale }), setError(null)))
      .catch((e: Error) => alive && setError(`Gagal memuat snapshot ${entry.file}: ${e.message}`));
    return () => {
      alive = false;
    };
  }, [boot, settings.tier, settings.days]);

  /* ---------- muat statistik pro MPL (hanya saat dipilih) ---------- */
  useEffect(() => {
    if (settings.statSource !== 'pro' || proFile) return;
    let alive = true;
    loadProStats()
      .then((r) => alive && (setProFile(r.data), setProError(null)))
      .catch(() => alive && setProError('Data MPL belum tersedia. Jalankan "npm run mpl" lalu muat ulang.'));
    return () => {
      alive = false;
    };
  }, [settings.statSource, proFile]);

  /* ---------- simpan lokal ---------- */
  useEffect(() => save(KEYS.settings, settings), [settings]);
  useEffect(() => save(KEYS.draft, { templateId: settings.templateId, actions }), [settings.templateId, actions]);
  useEffect(() => save(KEYS.pool, [...pool]), [pool]);
  useEffect(() => save(KEYS.freq, freq), [freq]);
  useEffect(() => save(KEYS.history, history), [history]);

  /** Statistik pro (jika dipilih dan tersedia); counter/sinergi tetap dari snapshot ranked. */
  const pro = useMemo(
    () => (settings.statSource === 'pro' && proFile ? aggregatePro(proFile, settings.proRegion, settings.proSeason) : null),
    [settings.statSource, settings.proRegion, settings.proSeason, proFile],
  );
  const model = useMemo(() => {
    if (!boot || !snap) return null;
    const base = snap.snapshot;
    const useProStats = pro && Object.keys(pro.stats).length > 0;
    const lanes = boot.laneFile ? buildProfile(boot.heroes, boot.laneFile, settings.statSource, loadOverrides()) : undefined;
    return new Model(boot.heroes, useProStats ? { ...base, stats: pro.stats, source: 'pro' } : base, lanes);
  }, [boot, snap, pro, settings.statSource]);
  const banNote = pro ? banDataNote(pro) : null;
  const view = useMemo(() => deriveDraft(settings.templateId, actions), [settings.templateId, actions]);

  /* ---------- simpan draft selesai ke riwayat ---------- */
  useEffect(() => {
    if (!view.done || !snap) return;
    const key = `${settings.templateId}:${actions.join(',')}`;
    if (savedFor.current === key) return;
    savedFor.current = key;
    setHistory((h) => {
      if (h.some((x) => x.templateId === settings.templateId && x.actions.join(',') === actions.join(','))) return h;
      const item: HistoryItem = {
        id: `${Date.now()}`,
        ts: Date.now(),
        templateId: settings.templateId,
        tier: settings.tier,
        days: settings.days,
        side: settings.side,
        patch: snap.snapshot.patch,
        actions,
      };
      return [item, ...h].slice(0, 30);
    });
  }, [view.done, actions, settings.templateId, settings.tier, settings.days, settings.side, snap]);

  /* ---------- lane pilihan pengguna: hanya hero yang masih ada di draft ---------- */
  useEffect(() => save(LANE_CHOICE_KEY, laneChoice), [laneChoice]);
  const fixed = useMemo(() => {
    const m = new Map<number, Lane>();
    for (const id of [...view.picks.blue, ...view.picks.red]) if (laneChoice[id]) m.set(id, laneChoice[id]);
    return m;
  }, [laneChoice, view]);
  const cycleLane = useCallback(
    (id: number, current: Lane | null) => {
      const options = validLanes(model?.lanes?.[id]).map((l) => l.lane);
      if (options.length < 2) return;
      const next = options[(options.indexOf(current ?? options[0]) + 1) % options.length];
      setLaneChoice((c) => ({ ...c, [id]: next }));
    },
    [model],
  );

  /* ---------- perspektif ---------- */
  const practice = settings.mode === 'practice';
  const step = view.step;
  const meSide: Side = practice ? (step?.side ?? settings.side) : settings.side;
  const enemySide = other(meSide);

  const results = useMemo(() => {
    if (!model || view.done) return null;
    const ourPicks = view.picks[meSide];
    const enemyPicks = view.picks[enemySide];
    const unavailable = view.used;

    const predicted =
      enemyPicks.length < 5
        ? predictPicks({ model, enemyPicks, ourPicks, unavailable, enemyPickNo: enemyPicks.length + 1, fixed })
        : [];

    let rec: Scored[] = [];
    let priority: PriorityInfo = {};
    if (ourPicks.length < 5) {
      const nextOur = nextPickIndex(view.steps, view.cursor, meSide);
      const enemyRemaining = nextOur >= 0 ? remainingPicks(view.steps, nextOur + 1, enemySide) : 0;
      const r = recommendPicks({
        model,
        ourPicks,
        enemyPicks,
        unavailable,
        ourPickNo: ourPicks.length + 1,
        enemyRemaining,
        lane: settings.lane,
        predicted,
        pool: settings.limitPool ? pool : undefined,
        fixed,
      });
      rec = r.items;
      priority = r.priority;
    }

    const bans =
      step?.type === 'ban'
        ? suggestBans({ model, ourPicks, enemyPicks, unavailable, fixed })
        : [];
    return { predicted, rec, bans, priority };
  }, [model, view, meSide, enemySide, step, settings.lane, settings.limitPool, pool, fixed]);

  /* ---------- aksi ---------- */
  const pick = useCallback(
    (id: number) => {
      if (view.done || view.used.has(id)) return;
      setActions((a) => [...a, id]);
      if (step?.type === 'pick') setFreq((f) => ({ ...f, [id]: (f[id] ?? 0) + 1 }));
    },
    [view, step],
  );
  const undo = () => setActions((a) => a.slice(0, -1));
  const reset = () => {
    if (actions.length > 0 && !view.done && !window.confirm('Reset draft? Semua input akan dihapus.')) return;
    savedFor.current = null;
    setActions([]);
    setLaneChoice({});
  };
  const patchSettings = (patch: Partial<Settings>) => {
    if (patch.templateId && patch.templateId !== settings.templateId) {
      if (actions.length > 0 && !window.confirm('Ganti template akan mereset draft saat ini. Lanjutkan?')) return;
      setActions([]);
      savedFor.current = null;
    }
    setSettings((s) => ({ ...s, ...patch }));
  };
  const togglePool = (id: number) =>
    setPool((p) => {
      const n = new Set(p);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const loadHistory = (h: HistoryItem) => {
    setSettings((s) => ({ ...s, templateId: h.templateId, side: h.side, tier: h.tier as Tier, days: h.days }));
    savedFor.current = `${h.templateId}:${h.actions.join(',')}`;
    setActions(h.actions);
    setDialog(null);
  };

  /* ---------- render ---------- */
  if (error && !boot) {
    return (
      <main className="app">
        <div className="card error" role="alert">
          <h2>Data belum tersedia</h2>
          <p>{error}</p>
          <p className="muted">
            Jalankan <code>npm run snapshot</code> untuk membuat snapshot data, lalu muat ulang halaman.
          </p>
        </div>
      </main>
    );
  }
  if (!boot || !model || !snap || !results && !view.done) {
    return (
      <main className="app">
        {error ? <p className="card error">{error}</p> : <PageSkeleton />}
      </main>
    );
  }

  const tpl = getTemplate(settings.templateId);
  const ageDays = (Date.now() - new Date(snap.snapshot.generatedAt).getTime()) / 86_400_000;
  const isMyTurn = !!step && step.side === meSide;
  const turnText = view.done
    ? 'Draft selesai'
    : `${stepLabel(view, view.cursor)} · ${practice ? 'latihan' : isMyTurn ? 'giliranmu' : 'giliran lawan'}`;
  const r = results ?? { predicted: [], rec: [], bans: [], priority: {} as PriorityInfo };

  const isBan = step?.type === 'ban';
  const enemyPicking = step?.type === 'pick' && step.side === enemySide;
  const mePicking = step?.type === 'pick' && step.side === meSide;
  const laneNote = settings.lane === 'all' ? 'semua lane' : `lane ${settings.lane.toUpperCase()}`;

  const banPanel = isBan && (
    <ResultList
      key="ban"
      title={`Saran ban (${SIDE_LABEL[meSide]})`}
      subtitle={
        step!.side === meSide
          ? 'Hero meta yang lolos ban, urut Priority Score (skor ancaman)'
          : 'Giliran lawan ban — ini kandidat ban berikutnya untukmu'
      }
      items={r.bans}
      model={model}
      kind="score"
      highlight={step!.side === meSide}
      onPick={pick}
    />
  );
  const predPanel = (
    <ResultList
      key="pred"
      title="Prediksi pick lawan"
      subtitle={
        enemyPicking
          ? `Giliran lawan sekarang (${SIDE_LABEL[enemySide]})`
          : r.predicted.length
            ? 'Perkiraan pick lawan berikutnya'
            : ''
      }
      items={r.predicted}
      model={model}
      kind="prob"
      highlight={enemyPicking}
      empty="Lawan sudah memilih 5 hero."
      onPick={enemyPicking || isBan ? pick : undefined}
    />
  );
  const recPanel = (
    <ResultList
      key="rec"
      title="Rekomendasi untukmu"
      subtitle={`${mePicking ? 'Giliranmu' : 'Persiapan pick berikutnya'} · ${laneNote}${settings.limitPool ? ' · hero pool' : ''}`}
      items={r.rec}
      model={model}
      kind="score"
      highlight={mePicking}
      empty={
        view.picks[meSide].length >= 5
          ? 'Timmu sudah memilih 5 hero.'
          : 'Tidak ada kandidat. Coba ganti lane ke "Semua lane" atau longgarkan hero pool.'
      }
      onPick={mePicking ? pick : undefined}
      top={
        mePicking ? (
          <PriorityBanner info={r.priority} model={model} turnKey={`${settings.templateId}:${view.cursor}`} onPick={pick} />
        ) : undefined
      }
    />
  );
  const panels = isBan
    ? [banPanel, recPanel]
    : enemyPicking
      ? [predPanel, recPanel]
      : [recPanel, predPanel];

  return (
    <main className="app">
      <header className="top">
        <div>
          <h1>Draft Assistant</h1>
          <p className="muted">Prediksi dan rekomendasi draft Mobile Legends</p>
        </div>
        <button type="button" className="btn btn--ghost" onClick={() => setDialog('history')}>
          <History size={16} aria-hidden />
          Riwayat ({history.length})
        </button>
      </header>

      <div className="draft-layout">
      <div className="draft-main">
      <details className="card setup-card" open={actions.length === 0}>
        <summary>Pengaturan draft</summary>
        <SetupPanel
          settings={settings}
          manifest={boot.manifest}
          poolSize={pool.size}
          proFile={proFile}
          proError={proError}
          banNote={banNote}
          onChange={patchSettings}
          onManagePool={() => setDialog('pool')}
        />
      </details>

      <div className={`turn${view.done ? ' turn--done' : isMyTurn || practice ? ` turn--${step?.side}` : ' turn--enemy'}`} role="status" aria-live="polite">
        <strong>{turnText}</strong>
        <span className="turn__btns">
          <button type="button" className="btn" onClick={undo} disabled={actions.length === 0}>
            <Undo2 size={16} aria-hidden />
            Undo
          </button>
          <button type="button" className="btn btn--ghost" onClick={reset} disabled={actions.length === 0}>
            <RotateCcw size={16} aria-hidden />
            Reset
          </button>
        </span>
      </div>

      <DraftBoard view={view} model={model} meSide={practice ? null : settings.side} fixed={fixed} onCycleLane={model.lanes ? cycleLane : undefined} />

      {view.done ? (
        <>
          <Summary view={view} model={model} meSide={practice ? null : settings.side} fixed={fixed} />
          <button type="button" className="btn btn--primary btn--block" onClick={reset}>
            Draft baru
          </button>
        </>
      ) : (
        <HeroPicker heroes={boot.heroes} unavailable={view.used} freq={freq} onPick={pick} lanes={model.lanes} />
      )}
      </div>
      {!view.done && <div className="draft-side">{panels}</div>}
      </div>

      {tpl.verified === false && (
            <p className="note">
              <AlertTriangle size={16} aria-hidden className="note__icon" />
              <span>{tpl.note}</span>
            </p>
          )}

      <p className="muted freshness">
        Data diperbarui: {fmtDate(snap.snapshot.generatedAt)} · patch {snap.snapshot.patch} · tier {settings.tier} ·{' '}
        {snap.snapshot.days} hari
        {snap.snapshot.source === 'mlbbhub' && ' · sumber cadangan MLBBHub (Rone Arena tidak tersedia)'}
        {snap.snapshot.synergySource === 'carried' && ' · sinergi dari snapshot sebelumnya'}
        {pro && ` · statistik: Pro MPL (${pro.games} game)`}
        {(snap.stale || boot.stale) && ' · memakai salinan tersimpan (server tidak terjangkau)'}
        {ageDays > STALE_DAYS && ` · data berumur ${Math.floor(ageDays)} hari, meta mungkin berubah`}
      </p>
      {pro && <ProAttribution titles={pro.pageTitles} />}

      {dialog === 'pool' && (
        <PoolDialog
          heroes={boot.heroes}
          pool={pool}
          onToggle={togglePool}
          onClear={() => setPool(new Set())}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'history' && (
        <HistoryDialog
          items={history}
          heroName={(id) => model.name(id)}
          onLoad={loadHistory}
          onDelete={(id) => setHistory((h) => h.filter((x) => x.id !== id))}
          onClose={() => setDialog(null)}
        />
      )}
    </main>
  );
}

function ProAttribution({ titles }: { titles: string[] }) {
  return (
    <p className="muted freshness">
      Data pertandingan MPL dari Liquipedia, dilisensikan{' '}
      <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">
        CC BY-SA 3.0
      </a>
      .{' '}
      {titles.slice(0, 8).map((t, i) => (
        <span key={t}>
          {i > 0 && ', '}
          <a href={liquipediaUrl(t)} target="_blank" rel="noreferrer">
            {t.replace('MPL/', '')}
          </a>
        </span>
      ))}
      {titles.length > 8 && ` dan ${titles.length - 8} halaman lain`}
    </p>
  );
}
