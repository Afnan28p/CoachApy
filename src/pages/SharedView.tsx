import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Eye, FileDown, ImageDown, Pause, Play } from 'lucide-react';
import type { Board } from '../lib/board';
import { boardToPng, downloadBlob, safeFileName } from '../lib/exportImage';
import type { SharePayload } from '../lib/share';
import { decodeShare } from '../lib/share';
import { useHeroes } from '../lib/useGameData';
import { PLAY_CATEGORIES } from '../lib/workspace';
import { BoardCanvas } from '../components/board/BoardCanvas';
import { usePlayback } from '../components/board/usePlayback';
import { HeroChips } from '../components/HeroChips';
import type { Hero } from '../types';

const SIDE = { any: 'Belum ditentukan', blue: 'Biru', red: 'Merah' };

/** Batas tunggu gambar sebelum dialog cetak dibuka, supaya koneksi lambat tidak membuat tombolnya terasa mati. */
const IMAGE_WAIT_MS = 8000;

/** Dialog cetak hanya memotret yang sudah dimuat: tunggu peta dan potret hero di storyboard. */
function imagesReady(): Promise<unknown> {
  const urls = [...new Set([...document.querySelectorAll('.print-sheet image')].map((i) => i.getAttribute('href') ?? ''))].filter(Boolean);
  const all = urls.map(
    (u) =>
      new Promise((done) => {
        const img = new Image();
        img.onload = img.onerror = done;
        img.src = u;
      }),
  );
  return Promise.race([Promise.all(all), new Promise((done) => setTimeout(done, IMAGE_WAIT_MS))]);
}

/** Semua frame sebagai storyboard untuk cetak. */
function PrintFrames({ board, byId }: { board: Board; byId: Map<number, Hero> }) {
  return (
    <div className="print-sheet">
      <h1>{board.title}</h1>
      <div className="print-grid">
        {board.frames.map((f, n) => (
          <figure key={f.id}>
            <BoardCanvas tokens={board.tokens} frame={f} heroes={byId} readOnly />
            <figcaption>
              <b>
                Frame {n + 1} · {f.time}
              </b>{' '}
              {f.note}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function BoardView({ board, byId, printing }: { board: Board; byId: Map<number, Hero>; printing: boolean }) {
  const [index, setIndex] = useState(0);
  const { playing, positions, play, stop } = usePlayback(board, index, setIndex);
  const frame = board.frames[index];
  const png = async () => {
    const svg = document.querySelector<SVGSVGElement>('.viewer .board-svg');
    if (svg) downloadBlob(await boardToPng(svg), `${safeFileName(board.title)}-frame-${index + 1}.png`);
  };
  return (
    <>
    {printing && <PrintFrames board={board} byId={byId} />}
    <div className={`viewer${printing ? ' no-print' : ''}`}>
      <div className="topbar">
        <h1 className="topbar__heading">{board.title}</h1>
        <button type="button" className="btn btn--primary" onClick={playing ? stop : play} disabled={board.frames.length < 2}>
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {playing ? 'Berhenti' : 'Putar'}
        </button>
        <button type="button" className="btn" onClick={png}>
          <ImageDown size={16} aria-hidden />
          PNG
        </button>
      </div>
      <BoardCanvas tokens={board.tokens} frame={frame} positions={positions} heroes={byId} readOnly />
      <ol className="frames" aria-label="Frame skenario">
        {board.frames.map((f, n) => (
          <li key={f.id}>
            <button type="button" className={`frame${n === index ? ' frame--on' : ''}`} aria-current={n === index} onClick={() => setIndex(n)}>
              <b>{n + 1}</b>
              <span>{f.time}</span>
            </button>
          </li>
        ))}
      </ol>
      {frame.note && <p className="viewer__note">{frame.note}</p>}
    </div>
    </>
  );
}

function PlayView({ p, byId }: { p: Extract<SharePayload, { kind: 'play' }>; byId: Map<number, Hero> }) {
  const { play, team } = p;
  return (
    <>
      <div className="top">
        <div>
          <h1>{play.title}</h1>
          <p className="muted">
            Playbook {team} · {PLAY_CATEGORIES.find((c) => c.id === play.category)?.label}
          </p>
        </div>
      </div>
      <section className="card stack">
        <h3 className="side-h">Hero inti</h3>
        <HeroChips ids={play.heroes} byId={byId} />
      </section>
      {play.text && (
        <section className="card stack">
          <h3 className="side-h">Penjelasan</h3>
          <p className="whitespace-pre-wrap">{play.text}</p>
        </section>
      )}
    </>
  );
}

function PlanView({ p, byId }: { p: Extract<SharePayload, { kind: 'plan' }>; byId: Map<number, Hero> }) {
  const { plan, team } = p;
  return (
    <>
      <div className="top">
        <div>
          <h1>Lawan: {plan.opponent}</h1>
          <p className="muted">
            Rencana {team} · sisi kita: {SIDE[plan.side]}
          </p>
        </div>
      </div>
      <div className="plan-grid">
        <section className="card stack">
          <h3 className="side-h">Target ban</h3>
          <HeroChips ids={plan.banTargets} byId={byId} />
        </section>
        <section className="card stack">
          <h3 className="side-h">First pick</h3>
          <HeroChips ids={plan.firstPicks} byId={byId} />
        </section>
        <section className="card stack plan-wide">
          <h3 className="side-h">Counter cadangan</h3>
          {plan.counters.length === 0 && <p className="muted">Belum ada.</p>}
          {plan.counters.map((c) => (
            <div key={c.enemy} className="counter-row">
              <div className="counter-row__head">
                <span className="muted">Jika lawan pick</span>
                <HeroChips ids={[c.enemy]} byId={byId} />
              </div>
              <HeroChips ids={c.answers} byId={byId} />
            </div>
          ))}
        </section>
        {plan.notes && (
          <section className="card stack plan-wide">
            <h3 className="side-h">Catatan</h3>
            <p className="whitespace-pre-wrap">{plan.notes}</p>
          </section>
        )}
      </div>
    </>
  );
}

export default function SharedView() {
  const { code } = useParams();
  const { byId, heroes } = useHeroes();
  const [payload, setPayload] = useState<SharePayload | null | undefined>(undefined);
  const [params] = useSearchParams();
  const [printing, setPrinting] = useState(false);
  const autoPrinted = useRef(false);

  const doPrint = useCallback(() => {
    setPrinting(true);
    window.addEventListener('afterprint', () => setPrinting(false), { once: true });
    // tunggu storyboard selesai dirender, lalu gambarnya
    requestAnimationFrame(() => {
      requestAnimationFrame(async () => {
        await imagesReady();
        window.print();
      });
    });
  }, []);

  useEffect(() => {
    if (payload && heroes && params.get('cetak') && !autoPrinted.current) {
      autoPrinted.current = true;
      doPrint();
    }
  }, [payload, heroes, params, doPrint]);

  useEffect(() => {
    let alive = true;
    decodeShare(code ?? '').then((p) => alive && setPayload(p));
    return () => {
      alive = false;
    };
  }, [code]);

  return (
    <main className="app">
      <div className="readonly no-print">
        <Eye size={14} aria-hidden />
        <span className="flex-1">Hanya lihat. Perubahan tidak bisa disimpan dari halaman ini.</span>
        {payload && (
          <button type="button" className="btn" onClick={doPrint}>
            <FileDown size={16} aria-hidden />
            Simpan PDF
          </button>
        )}
      </div>
      {payload === null && <p className="note">Link ini rusak atau tidak lengkap. Minta link baru dari coach.</p>}
      {payload && heroes && payload.kind === 'board' && <BoardView board={payload.board} byId={byId} printing={printing} />}
      {payload && heroes && payload.kind === 'plan' && <PlanView p={payload} byId={byId} />}
      {payload && heroes && payload.kind === 'play' && <PlayView p={payload} byId={byId} />}
    </main>
  );
}
