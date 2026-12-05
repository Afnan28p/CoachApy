import { useEffect, useRef, useState } from 'react';
import type { TrendPoint } from '../lib/playerStats';

const H = 200;
const PAD = { top: 16, right: 44, bottom: 26, left: 34 };
const RESULT = { win: 'Menang', loss: 'Kalah', draw: 'Seri' };
const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });

const niceMax = (v: number) => (v <= 4 ? 4 : v <= 8 ? 8 : Math.ceil(v / 4) * 4);

/** Satu seri KDA per scrim. Sumbu mulai dari nol; label langsung hanya di titik terakhir. */
export function TrendChart({ points, heroName }: { points: TrendPoint[]; heroName: (id?: number) => string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const max = niceMax(Math.max(...points.map((p) => p.kda), 1));
  const plotW = width - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length > 1 ? (plotW * i) / (points.length - 1) : plotW / 2);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const line = points.map((p, i) => `${x(i)},${y(p.kda)}`).join(' ');
  const last = points.length - 1;
  const cur = active === null ? null : points[active];

  const nearest = (clientX: number) => {
    const left = box.current?.getBoundingClientRect().left ?? 0;
    let best = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - (clientX - left)) < Math.abs(x(best) - (clientX - left))) best = i;
    });
    setActive(best);
  };

  return (
    <div className="trend" ref={box}>
      <svg
        width={width}
        height={H}
        role="img"
        aria-label={`Tren KDA ${points.length} scrim, terakhir ${fmt(points[last].kda)}`}
        onPointerMove={(e) => nearest(e.clientX)}
        onPointerDown={(e) => nearest(e.clientX)}
        onPointerLeave={() => setActive(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="#1F2E4D" strokeWidth={1} />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#8A9BB8">
              {fmt(t)}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 8} fontSize={11} fill="#8A9BB8">
          {points[0].date}
        </text>
        {last > 0 && (
          <text x={width - PAD.right} y={H - 8} fontSize={11} fill="#8A9BB8" textAnchor="end">
            {points[last].date}
          </text>
        )}
        {cur && active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={H - PAD.bottom} stroke="#8A9BB8" strokeWidth={1} />}
        {last > 0 && <polyline points={line} fill="none" stroke="#2F80FF" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        {points.map((p, i) => (
          <circle key={p.scrimId} cx={x(i)} cy={y(p.kda)} r={active === i ? 6 : 4} fill="#2F80FF" stroke="#0D1526" strokeWidth={2} />
        ))}
        <text x={x(last) + 8} y={y(points[last].kda) + 4} fontSize={12} fontWeight={600} fill="#E6EDF7">
          {fmt(points[last].kda)}
        </text>
      </svg>
      {cur && active !== null && (
        <div className="trend__tip" style={{ left: Math.min(Math.max(x(active) - 80, 0), width - 170), top: 4 }} role="status">
          <b>
            {cur.date} · {cur.opponent}
          </b>
          <span>
            KDA {fmt(cur.kda)} ({cur.k}/{cur.d}/{cur.a})
          </span>
          <span>
            {RESULT[cur.result]}
            {cur.hero !== undefined ? ` · ${heroName(cur.hero)}` : ''}
          </span>
        </div>
      )}
    </div>
  );
}
