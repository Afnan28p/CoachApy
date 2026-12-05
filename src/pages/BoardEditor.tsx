import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Eraser,
  FileDown,
  Hand,
  ImageDown,
  Lock,
  LockOpen,
  MousePointer2,
  Pause,
  Pencil,
  Play,
  Redo2,
  Share2,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Board, Point } from '../lib/board';
import {
  addDrawing,
  addToken,
  commit,
  heroBlockReason,
  historyOf,
  insertFrameAfter,
  moveFrame,
  moveToken,
  redo,
  removeDrawing,
  removeFrame,
  removeToken,
  undo,
  updateFrame,
} from '../lib/board';
import { boardToPng, downloadBlob, safeFileName } from '../lib/exportImage';
import { MAX_SHARE_CHARS, encodeShare, openPrintView, shareUrl } from '../lib/share';
import { useHeroes } from '../lib/useGameData';
import { activeTeam, patchTeam, updateWorkspace, upsertBoard, useSaveFailed, useWorkspace } from '../lib/workspace';
import { BoardCanvas } from '../components/board/BoardCanvas';
import type { Tool } from '../components/board/BoardCanvas';
import { usePlayback } from '../components/board/usePlayback';
import { toast } from '../components/Feedback';
import { HeroPicker } from '../components/HeroPicker';

const TOOLS: { id: Tool; label: string; icon: LucideIcon }[] = [
  { id: 'move', label: 'Pindah token', icon: MousePointer2 },
  { id: 'pan', label: 'Geser peta', icon: Hand },
  { id: 'pen', label: 'Pena', icon: Pencil },
  { id: 'arrow', label: 'Panah', icon: ArrowUpRight },
  { id: 'circle', label: 'Area', icon: Circle },
  { id: 'text', label: 'Label teks', icon: Type },
  { id: 'erase', label: 'Hapus', icon: Eraser },
];
const COLORS = [
  { value: '#22D3EE', label: 'Cyan' },
  { value: '#5AA9FF', label: 'Biru' },
  { value: '#FF4D5E', label: 'Merah' },
  { value: '#F5B942', label: 'Kuning' },
  { value: '#E6EDF7', label: 'Putih' },
];
const EXTRAS = [
  { kind: 'objective' as const, label: 'Turtle' },
  { kind: 'objective' as const, label: 'Lord' },
  { kind: 'minion' as const, label: 'Minion' },
];

function Editor({ teamId, initial }: { teamId: string; initial: Board }) {
  const { heroes, byId, error } = useHeroes();
  const saveFailed = useSaveFailed();
  const [hist, setHist] = useState(() => historyOf(initial));
  const [index, setIndex] = useState(0);
  const [tool, setTool] = useState<Tool>('move');
  const [color, setColor] = useState(COLORS[0].value);
  const [text, setText] = useState('');
  const [side, setSide] = useState<'blue' | 'red'>('blue');
  const [lockTokens, setLockTokens] = useState(false);
  const [lockDrawings, setLockDrawings] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  const board = hist.present;
  const i = Math.min(index, board.frames.length - 1);
  const frame = board.frames[i];
  const { playing, positions, play, stop } = usePlayback(board, i, setIndex);

  useEffect(() => {
    updateWorkspace((s) => patchTeam(s, teamId, (t) => upsertBoard(t, board)));
  }, [board, teamId]);

  const apply = useCallback((fn: (b: Board) => Board) => setHist((h) => commit(h, fn(h.present))), []);
  const doUndo = useCallback(() => setHist(undo), []);
  const doRedo = useCallback(() => setHist(redo), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('input, textarea')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doUndo, doRedo]);

  const onBoard = useMemo(() => new Set(board.tokens.flatMap((t) => (t.heroId ? [t.heroId] : []))), [board.tokens]);
  const onMove = useCallback((id: string, to: Point) => apply((b) => moveToken(b, i, id, to)), [apply, i]);

  const addHero = (heroId: number) => {
    const reason = heroBlockReason(board, side, heroId);
    setNotice(reason);
    if (reason) return;
    apply((b) => addToken(b, { kind: 'hero', team: side, heroId, label: byId.get(heroId)?.name ?? `Hero ${heroId}` }));
  };

  const share = async () => {
    const url = shareUrl(await encodeShare({ kind: 'board', board }));
    if (url.length > MAX_SHARE_CHARS) {
      setLink(null);
      setNotice('Papan terlalu besar untuk link. Kurangi coretan pena atau bagikan lewat cadangan tim.');
      return;
    }
    setLink(url);
    await navigator.clipboard?.writeText(url).catch(() => {});
    toast('Link hanya-lihat disalin');
  };

  const exportPng = async () => {
    const svg = document.querySelector<SVGSVGElement>('.board-svg');
    if (!svg) return;
    try {
      downloadBlob(await boardToPng(svg), `${safeFileName(board.title)}-frame-${i + 1}.png`);
      toast('PNG diunduh');
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  if (error) return <p className="note">{error}</p>;

  return (
    <div className="app">
      <div className="topbar">
        <Link to="/tim" className="btn btn--ghost" aria-label="Kembali ke workspace">
          <ArrowLeft size={16} aria-hidden />
        </Link>
        <input
          className="topbar__title"
          value={board.title}
          maxLength={120}
          aria-label="Judul papan"
          onChange={(e) => {
            const title = e.target.value;
            apply((b) => ({ ...b, title }));
          }}
        />
        <button type="button" className="btn" onClick={doUndo} disabled={!hist.past.length} aria-label="Undo">
          <Undo2 size={16} aria-hidden />
        </button>
        <button type="button" className="btn" onClick={doRedo} disabled={!hist.future.length} aria-label="Redo">
          <Redo2 size={16} aria-hidden />
        </button>
        <button type="button" className="btn btn--primary" onClick={playing ? stop : play} disabled={board.frames.length < 2}>
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {playing ? 'Berhenti' : 'Putar'}
        </button>
        <button type="button" className="btn" onClick={share}>
          <Share2 size={16} aria-hidden />
          Bagikan
        </button>
        <button type="button" className="btn" onClick={exportPng}>
          <ImageDown size={16} aria-hidden />
          PNG
        </button>
        <button type="button" className="btn" onClick={() => openPrintView({ kind: 'board', board })}>
          <FileDown size={16} aria-hidden />
          PDF
        </button>
      </div>

      {saveFailed && <p className="note">Penyimpanan browser penuh, perubahan terakhir belum tersimpan. Unduh cadangan tim sekarang.</p>}
      {notice && <p className="note">{notice}</p>}
      {link && (
        <div className="share-box">
          <span className="muted">Link hanya-lihat sudah disalin. Papan di link ini tidak ikut berubah saat kamu mengedit lagi.</span>
          <input readOnly value={link} aria-label="Link hanya-lihat" onFocus={(e) => e.target.select()} />
        </div>
      )}

      <div className="board-layout">
        <div className="board-main">
          <div className="toolbar" role="toolbar" aria-label="Alat papan">
            {TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`tool${tool === t.id ? ' tool--on' : ''}`}
                aria-label={t.label}
                aria-pressed={tool === t.id}
                title={t.label}
                onClick={() => setTool(t.id)}
              >
                <t.icon size={18} aria-hidden />
              </button>
            ))}
            <span className="toolbar__gap" />
            {COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                className={`swatch${color === c.value ? ' swatch--on' : ''}`}
                style={{ background: c.value }}
                aria-label={`Warna ${c.label}`}
                aria-pressed={color === c.value}
                onClick={() => setColor(c.value)}
              />
            ))}
            <span className="toolbar__gap" />
            <button type="button" className={`tool tool--wide${lockTokens ? ' tool--on' : ''}`} aria-pressed={lockTokens} onClick={() => setLockTokens(!lockTokens)}>
              {lockTokens ? <Lock size={16} aria-hidden /> : <LockOpen size={16} aria-hidden />}
              Token
            </button>
            <button type="button" className={`tool tool--wide${lockDrawings ? ' tool--on' : ''}`} aria-pressed={lockDrawings} onClick={() => setLockDrawings(!lockDrawings)}>
              {lockDrawings ? <Lock size={16} aria-hidden /> : <LockOpen size={16} aria-hidden />}
              Coretan
            </button>
          </div>
          {tool === 'text' && (
            <input className="search" placeholder="Tulis label, lalu ketuk peta" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} aria-label="Isi label teks" />
          )}

          <BoardCanvas
            tokens={board.tokens}
            frame={frame}
            positions={positions}
            heroes={byId}
            readOnly={playing}
            tool={tool}
            color={color}
            text={text}
            lockTokens={lockTokens}
            lockDrawings={lockDrawings}
            onMoveToken={onMove}
            onRemoveToken={(id) => apply((b) => removeToken(b, id))}
            onAddDrawing={(d) => apply((b) => addDrawing(b, i, d))}
            onRemoveDrawing={(id) => apply((b) => removeDrawing(b, i, id))}
          />

          <ol className="frames" aria-label="Frame skenario">
            {board.frames.map((f, n) => (
              <li key={f.id}>
                <button type="button" className={`frame${n === i ? ' frame--on' : ''}`} aria-current={n === i} onClick={() => setIndex(n)}>
                  <b>{n + 1}</b>
                  <span>{f.time}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="frame-tools">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                apply((b) => insertFrameAfter(b, i));
                setIndex(i + 1);
              }}
            >
              <Copy size={16} aria-hidden />
              Frame berikutnya
            </button>
            <button type="button" className="btn" aria-label="Geser frame ke kiri" disabled={i === 0} onClick={() => { apply((b) => moveFrame(b, i, -1)); setIndex(i - 1); }}>
              <ChevronLeft size={16} aria-hidden />
            </button>
            <button type="button" className="btn" aria-label="Geser frame ke kanan" disabled={i === board.frames.length - 1} onClick={() => { apply((b) => moveFrame(b, i, 1)); setIndex(i + 1); }}>
              <ChevronRight size={16} aria-hidden />
            </button>
            <button type="button" className="btn btn--ghost" aria-label="Hapus frame" disabled={board.frames.length < 2} onClick={() => apply((b) => removeFrame(b, i))}>
              <Trash2 size={16} aria-hidden />
            </button>
          </div>
        </div>

        <aside className="board-side">
          <div className="card stack">
            <h3 className="side-h">Frame {i + 1}</h3>
            <label className="field">
              <span>Menit permainan</span>
              <input className="input" key={`t${frame.id}`} defaultValue={frame.time} maxLength={12} placeholder="1:45" onBlur={(e) => e.target.value !== frame.time && apply((b) => updateFrame(b, i, { time: e.target.value }))} />
            </label>
            <label className="field">
              <span>Catatan langkah</span>
              <textarea className="input" key={`n${frame.id}`} rows={2} defaultValue={frame.note} maxLength={500} placeholder="Roam turun ke Turtle sebelum 1:45" onBlur={(e) => e.target.value !== frame.note && apply((b) => updateFrame(b, i, { note: e.target.value }))} />
            </label>
          </div>
          <div className="card stack">
            <h3 className="side-h">Tambah token</h3>
            <div className="seg">
              <button type="button" className={`seg__btn${side === 'blue' ? ' seg__btn--on' : ''}`} aria-pressed={side === 'blue'} onClick={() => setSide('blue')}>
                Biru
              </button>
              <button type="button" className={`seg__btn seg__btn--red${side === 'red' ? ' seg__btn--on' : ''}`} aria-pressed={side === 'red'} onClick={() => setSide('red')}>
                Merah
              </button>
            </div>
            <div className="row">
              {EXTRAS.map((x) => (
                <button
                  key={x.label}
                  type="button"
                  className="chip"
                  onClick={() => apply((b) => addToken(b, { kind: x.kind, team: x.kind === 'minion' ? side : 'neutral', label: x.label }))}
                >
                  {x.label}
                </button>
              ))}
            </div>
          </div>
          {heroes && <HeroPicker heroes={heroes} unavailable={onBoard} freq={{}} hideFrequent onPick={addHero} />}
        </aside>
      </div>
    </div>
  );
}

export default function BoardEditor() {
  const { id } = useParams();
  const ws = useWorkspace();
  const team = activeTeam(ws);
  const board = team?.boards.find((b) => b.id === id);
  if (!team || !board) {
    return (
      <main className="app">
        <p className="note">Papan tidak ditemukan di workspace ini.</p>
        <Link to="/tim" className="btn">
          Kembali ke workspace
        </Link>
      </main>
    );
  }
  return (
    <main>
      <Editor key={board.id} teamId={team.id} initial={board} />
    </main>
  );
}
