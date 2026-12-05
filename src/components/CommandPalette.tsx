import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, CornerDownLeft, FileText, LayoutGrid, Map as MapIcon, Search, Swords } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { activeTeam, useWorkspace } from '../lib/workspace';
import { prefetch } from '../lib/routes';

interface Cmd {
  label: string;
  hint: string;
  to: string;
  icon: LucideIcon;
}

const PAGES: Cmd[] = [
  { label: 'Draft Assistant', hint: 'Prediksi dan rekomendasi', to: '/draft', icon: Swords },
  { label: 'Latihan draft', hint: 'Lawan AI', to: '/latihan', icon: Swords },
  { label: 'Lane hero', hint: 'Lane utama dan flex', to: '/lane-hero', icon: Swords },
  { label: 'Papan simulasi', hint: 'Peta, rotasi, skenario', to: '/papan', icon: MapIcon },
  { label: 'Scouting lawan', hint: 'Profil tim MPL', to: '/scouting', icon: Search },
  { label: 'Workspace tim', hint: 'Tim dan semua materi', to: '/tim', icon: LayoutGrid },
  { label: 'Susun draft', hint: 'Draft plan per lawan', to: '/tim?bagian=rencana', icon: ClipboardList },
  { label: 'Playbook', hint: 'Strategi tim', to: '/tim?bagian=playbook', icon: FileText },
  { label: 'Review scrim', hint: 'Catatan dan VOD', to: '/tim?bagian=scrim', icon: FileText },
  { label: 'Jadwal', hint: 'Kalender dan pengingat', to: '/jadwal', icon: LayoutGrid },
  { label: 'Statistik pemain', hint: 'Tren KDA', to: '/statistik', icon: LayoutGrid },
];

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const ws = useWorkspace();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const all = useMemo(() => {
    const t = activeTeam(ws);
    if (!t) return PAGES;
    return [
      ...PAGES,
      ...t.boards.map((b) => ({ label: b.title, hint: 'Papan', to: `/papan/${b.id}`, icon: MapIcon })),
      ...t.plans.map((p) => ({ label: p.opponent, hint: 'Draft plan', to: `/rencana/${p.id}`, icon: ClipboardList })),
      ...t.playbook.map((p) => ({ label: p.title, hint: 'Playbook', to: `/playbook/${p.id}`, icon: FileText })),
      ...t.scrims.map((s) => ({ label: s.opponent, hint: `Scrim ${s.date}`, to: `/scrim/${s.id}`, icon: FileText })),
    ];
  }, [ws]);

  const list = useMemo(() => {
    const n = clean(q);
    return (n ? all.filter((c) => clean(`${c.label} ${c.hint}`).includes(n)) : all).slice(0, 8);
  }, [all, q]);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setSel(0);
    input.current?.focus();
  }, [open]);
  useEffect(() => setSel(0), [q]);

  if (!open) return null;
  const go = (c?: Cmd) => {
    if (!c) return;
    onClose();
    nav(c.to);
  };

  return (
    <div className="cmd" role="dialog" aria-modal="true" aria-label="Cari halaman" onMouseDown={onClose}>
      <div className="cmd__box" onMouseDown={(e) => e.stopPropagation()}>
        <div className="cmd__input">
          <Search size={18} aria-hidden />
          <input
            ref={input}
            value={q}
            placeholder="Cari halaman, papan, atau rencana"
            aria-label="Cari halaman, papan, atau rencana"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(s + 1, list.length - 1)));
              if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
              if (e.key === 'Enter') go(list[sel]);
            }}
          />
        </div>
        <ul className="cmd__list">
          {list.map((c, i) => (
            <li key={`${c.to}-${c.label}`}>
              <button type="button" className={i === sel ? 'is-on' : ''} onMouseEnter={() => (setSel(i), prefetch(c.to))} onClick={() => go(c)}>
                <c.icon size={16} aria-hidden />
                <span>{c.label}</span>
                <small>{c.hint}</small>
                {i === sel && <CornerDownLeft size={14} aria-hidden className="cmd__enter" />}
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="cmd__empty">Tidak ada hasil.</li>}
        </ul>
      </div>
    </div>
  );
}
