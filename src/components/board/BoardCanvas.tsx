import { memo, useEffect, useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent } from 'react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import type { Hero } from '../../types';
import type { Drawing, Frame, Point, Token } from '../../lib/board';
import { MAP_H, MAP_W, uid } from '../../lib/board';
import { MapFallback, MapLayer } from './MapArt';

export type Tool = 'move' | 'pan' | 'pen' | 'arrow' | 'circle' | 'text' | 'erase';

const TEAM_COLOR = { blue: '#2F80FF', red: '#FF4D5E', neutral: '#22D3EE' };
const MIN_VIEW = 400;
const ASPECT = MAP_H / MAP_W;
/** Ukuran token dan coretan dijaga dalam piksel layar, agar tetap terbaca di HP dan saat di-zoom. */
const TOKEN_PX = { small: 14, large: 18 };
const STROKE_PX = 3;
const TEXT_PX = 15;

interface Props {
  tokens: Token[];
  frame: Frame;
  /** posisi saat diputar; bila kosong memakai posisi frame */
  positions?: Record<string, Point> | null;
  heroes: Map<number, Hero>;
  readOnly?: boolean;
  tool?: Tool;
  color?: string;
  text?: string;
  lockTokens?: boolean;
  lockDrawings?: boolean;
  onMoveToken?: (id: string, to: Point) => void;
  onRemoveToken?: (id: string) => void;
  onAddDrawing?: (d: Drawing) => void;
  onRemoveDrawing?: (id: string) => void;
}

function DrawingView({ d, u }: { d: Drawing; u: number }) {
  const common = { 'data-drawing': d.id, stroke: d.color, fill: 'none', strokeWidth: STROKE_PX * u, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  if (d.type === 'pen') return <polyline {...common} points={d.points.map((p) => `${p.x},${p.y}`).join(' ')} />;
  if (d.type === 'circle') return <circle {...common} cx={d.center.x} cy={d.center.y} r={d.radius} fill={d.color} fillOpacity={0.12} />;
  if (d.type === 'text') {
    return (
      <text data-drawing={d.id} x={d.at.x} y={d.at.y} fill={d.color} fontSize={TEXT_PX * u} fontWeight={600} fontFamily="Chakra Petch, sans-serif" paintOrder="stroke" stroke="#070B14" strokeWidth={3 * u}>
        {d.text}
      </text>
    );
  }
  const a = Math.atan2(d.to.y - d.from.y, d.to.x - d.from.x);
  const size = 12 * u;
  const head = (o: number) => `${d.to.x - size * Math.cos(a + o)},${d.to.y - size * Math.sin(a + o)}`;
  return (
    <g data-drawing={d.id}>
      <line {...common} x1={d.from.x} y1={d.from.y} x2={d.to.x} y2={d.to.y} />
      <polygon data-drawing={d.id} points={`${d.to.x},${d.to.y} ${head(0.45)} ${head(-0.45)}`} fill={d.color} />
    </g>
  );
}

const Drawings = memo(function Drawings({ items, u }: { items: Drawing[]; u: number }) {
  return (
    <>
      {items.map((d) => (
        <DrawingView key={d.id} d={d} u={u} />
      ))}
    </>
  );
});

const TokenView = memo(function TokenView({ token, x, y, hero, scale }: { token: Token; x: number; y: number; hero?: Hero; scale: number }) {
  const ring = TEAM_COLOR[token.team];
  const small = token.kind === 'minion';
  const r = small ? 14 : 28;
  return (
    <g data-token={token.id} transform={`translate(${x} ${y}) scale(${scale})`} className="token">
      <circle r={r + 3} fill="#070B14" stroke={ring} strokeWidth={4} />
      {hero?.head ? (
        <image href={hero.head} x={-r} y={-r} width={r * 2} height={r * 2} clipPath="url(#token-clip)" preserveAspectRatio="xMidYMid slice" />
      ) : (
        <text textAnchor="middle" y={small ? 5 : 7} fontSize={small ? 13 : 20} fontWeight={700} fill={ring} fontFamily="Chakra Petch, sans-serif">
          {token.label.slice(0, 2)}
        </text>
      )}
      {!small && (
        <text y={r + 24} textAnchor="middle" pointerEvents="none" fontSize={19} fontWeight={600} fill="#E6EDF7" paintOrder="stroke" stroke="#070B14" strokeWidth={4} fontFamily="Inter, sans-serif">
          {token.label}
        </text>
      )}
    </g>
  );
});

type Gesture =
  | { kind: 'token'; id: string; dx: number; dy: number }
  | { kind: 'pan'; x: number; y: number }
  | { kind: 'draw' };

export function BoardCanvas(p: Props) {
  const { tool = 'move', readOnly, frame, tokens } = p;
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, w: MAP_W });
  const [px, setPx] = useState(900);
  const [mapFailed, setMapFailed] = useState(false);
  const [drag, setDragState] = useState<{ id: string; at: Point } | null>(null);
  const [draft, setDraftState] = useState<Drawing | null>(null);
  // Nilai terbaru disimpan juga di ref: pointerup bisa datang sebelum React merender gerakan terakhir,
  // dan membaca state di sana akan menjatuhkan langkah terakhir.
  const dragNow = useRef(drag);
  const draftNow = useRef(draft);
  const setDrag = (v: typeof drag) => {
    dragNow.current = v;
    setDragState(v);
  };
  const setDraft = (v: Drawing | null) => {
    draftNow.current = v;
    setDraftState(v);
  };
  const gesture = useRef<Gesture | null>(null);
  const touches = useRef(new Map<number, Point>());
  const pinch = useRef<number | null>(null);

  const clampView = (x: number, y: number, width: number) => {
    const w = Math.max(MIN_VIEW, Math.min(MAP_W, width));
    return { w, x: Math.max(0, Math.min(MAP_W - w, x)), y: Math.max(0, Math.min(MAP_H - w * ASPECT, y)) };
  };
  const zoomAt = (factor: number, cx?: number, cy?: number) =>
    setView((v) => {
      const w = v.w * factor;
      const ax = cx ?? v.x + v.w / 2;
      const ay = cy ?? v.y + (v.w * ASPECT) / 2;
      return clampView(ax - ((ax - v.x) * w) / v.w, ay - ((ay - v.y) * w) / v.w, w);
    });

  const toMap = (clientX: number, clientY: number): Point => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const pt = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: Math.round(pt.x), y: Math.round(pt.y) };
  };

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e.contentRect.width && setPx(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // roda tetikus harus non-pasif agar halaman tidak ikut bergulir
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const m = el.getScreenCTM();
      if (!m) return;
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      zoomAt(e.deltaY > 0 ? 1.15 : 0.87, pt.x, pt.y);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const down = (e: RPointerEvent<SVGSVGElement>) => {
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.current.size === 2) {
      // dua jari selalu berarti zoom; batalkan gerakan satu jari yang baru dimulai
      gesture.current = null;
      setDraft(null);
      setDrag(null);
      const [a, b] = [...touches.current.values()];
      pinch.current = Math.hypot(a.x - b.x, a.y - b.y);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = toMap(e.clientX, e.clientY);
    const target = e.target as Element;
    const tokenId = target.closest('[data-token]')?.getAttribute('data-token') ?? null;
    const drawingId = target.closest('[data-drawing]')?.getAttribute('data-drawing') ?? null;
    const startPan = () => (gesture.current = { kind: 'pan', x: e.clientX, y: e.clientY });

    if (readOnly || tool === 'pan') return void startPan();
    if (tool === 'move') {
      if (tokenId && !p.lockTokens) {
        const pos = (p.positions ?? frame.positions)[tokenId];
        gesture.current = { kind: 'token', id: tokenId, dx: pos.x - at.x, dy: pos.y - at.y };
        setDrag({ id: tokenId, at: pos });
      } else startPan();
      return;
    }
    if (tool === 'erase') {
      if (drawingId && !p.lockDrawings) p.onRemoveDrawing?.(drawingId);
      else if (tokenId && !p.lockTokens) p.onRemoveToken?.(tokenId);
      return;
    }
    if (p.lockDrawings) return;
    const color = p.color ?? '#22D3EE';
    if (tool === 'text') {
      if (p.text?.trim()) p.onAddDrawing?.({ id: uid(), type: 'text', color, at, text: p.text.trim() });
      return;
    }
    gesture.current = { kind: 'draw' };
    if (tool === 'pen') setDraft({ id: uid(), type: 'pen', color, points: [at] });
    if (tool === 'arrow') setDraft({ id: uid(), type: 'arrow', color, from: at, to: at });
    if (tool === 'circle') setDraft({ id: uid(), type: 'circle', color, center: at, radius: 0 });
  };

  const move = (e: RPointerEvent<SVGSVGElement>) => {
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.current.size === 2 && pinch.current) {
      const [a, b] = [...touches.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt(pinch.current / dist);
      pinch.current = dist;
      return;
    }
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'pan') {
      const rect = svgRef.current!.getBoundingClientRect();
      const k = view.w / rect.width;
      setView((v) => clampView(v.x - (e.clientX - g.x) * k, v.y - (e.clientY - g.y) * k, v.w));
      g.x = e.clientX;
      g.y = e.clientY;
      return;
    }
    const at = toMap(e.clientX, e.clientY);
    if (g.kind === 'token') return setDrag({ id: g.id, at: { x: at.x + g.dx, y: at.y + g.dy } });
    const d = draftNow.current;
    if (!d) return;
    if (d.type === 'pen') {
      const last = d.points[d.points.length - 1];
      if (Math.hypot(last.x - at.x, last.y - at.y) >= 5) setDraft({ ...d, points: [...d.points, at] });
    } else if (d.type === 'arrow') setDraft({ ...d, to: at });
    else if (d.type === 'circle') setDraft({ ...d, radius: Math.round(Math.hypot(d.center.x - at.x, d.center.y - at.y)) });
  };

  const up = (e: RPointerEvent<SVGSVGElement>) => {
    touches.current.delete(e.pointerId);
    if (touches.current.size < 2) pinch.current = null;
    const g = gesture.current;
    gesture.current = null;
    const moved = dragNow.current;
    if (g?.kind === 'token' && moved) p.onMoveToken?.(moved.id, moved.at);
    setDrag(null);
    const done = draftNow.current;
    if (g?.kind === 'draw' && done) {
      const usable =
        (done.type === 'pen' && done.points.length > 1) ||
        (done.type === 'arrow' && Math.hypot(done.from.x - done.to.x, done.from.y - done.to.y) > 10) ||
        (done.type === 'circle' && done.radius > 8);
      if (usable) p.onAddDrawing?.(done);
    }
    setDraft(null);
  };

  const pos = p.positions ?? frame.positions;
  /** satuan peta per piksel layar */
  const u = view.w / px;
  const tokenScale = ((px < 500 ? TOKEN_PX.small : TOKEN_PX.large) / 31) * u;
  return (
    <div className="board-canvas">
      {!mapFailed && <MapLayer view={view} onError={() => setMapFailed(true)} />}
      <svg
        ref={svgRef}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.w * ASPECT}`}
        role="img"
        aria-label="Peta papan simulasi"
        className={`board-svg board-svg--${readOnly ? 'view' : tool}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <defs>
          <clipPath id="token-clip">
            <circle r={28} />
          </clipPath>
        </defs>
        {mapFailed && <MapFallback />}
        <Drawings items={frame.drawings} u={u} />
        {draft && <DrawingView d={draft} u={u} />}
        {tokens.map((t) => {
          const at = drag?.id === t.id ? drag.at : pos[t.id];
          return at ? <TokenView key={t.id} token={t} x={at.x} y={at.y} hero={t.heroId ? p.heroes.get(t.heroId) : undefined} scale={tokenScale} /> : null;
        })}
      </svg>
      <div className="board-zoom">
        <button type="button" onClick={() => zoomAt(0.8)} aria-label="Perbesar">
          <ZoomIn size={18} aria-hidden />
        </button>
        <button type="button" onClick={() => zoomAt(1.25)} aria-label="Perkecil">
          <ZoomOut size={18} aria-hidden />
        </button>
        <button type="button" onClick={() => setView({ x: 0, y: 0, w: MAP_W })} aria-label="Tampilkan seluruh peta">
          <Maximize size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
