import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Menu, Search, X } from 'lucide-react';
import { prefetch } from '../lib/routes';
import { CommandPalette } from './CommandPalette';

interface NavItem {
  label: string;
  to: string;
  /** penjelasan singkat di menu turun */
  hint?: string;
}
interface NavEntry extends NavItem {
  /** awalan rute yang juga menandai menu ini aktif */
  match: string[];
  items?: NavItem[];
}

// Nama utama sama dengan nama fitur di halaman awal.
const NAV: NavEntry[] = [
  {
    label: 'Draft Assistant',
    to: '/draft',
    match: ['/draft', '/latihan', '/rencana', '/lane-hero'],
    items: [
      { label: 'Draft Assistant', to: '/draft', hint: 'Prediksi dan rekomendasi saat draft' },
      { label: 'Latihan draft', to: '/latihan', hint: 'Draft melawan AI' },
      { label: 'Susun draft', to: '/tim?bagian=rencana', hint: 'Draft plan per lawan' },
      { label: 'Lane hero', to: '/lane-hero', hint: 'Lane utama, flex, dan override' },
    ],
  },
  { label: 'Papan simulasi', to: '/papan', match: ['/papan'] },
  { label: 'Scouting lawan', to: '/scouting', match: ['/scouting'] },
  { label: 'Playbook', to: '/tim?bagian=playbook', match: ['/playbook'] },
  {
    label: 'Workspace tim',
    to: '/tim',
    match: ['/tim', '/scrim', '/jadwal', '/statistik', '/pemain'],
    items: [
      { label: 'Workspace tim', to: '/tim', hint: 'Tim, cadangan, dan semua materi' },
      { label: 'Review scrim', to: '/tim?bagian=scrim', hint: 'Catatan scrim dan VOD' },
      { label: 'Jadwal', to: '/jadwal', hint: 'Kalender dan pengingat' },
      { label: 'Statistik pemain', to: '/statistik', hint: 'Tren KDA dan hero' },
      { label: 'Anggota dan hero pool', to: '/tim?bagian=anggota', hint: 'Peran dan hero tiap pemain' },
    ],
  },
];

const CLOSE_DELAY_MS = 150;

function useActive() {
  const { pathname, search } = useLocation();
  const section = new URLSearchParams(search).get('bagian');
  return (e: NavEntry) => {
    const own = new URLSearchParams(e.to.split('?')[1] ?? '').get('bagian');
    if (e.to.startsWith('/tim?')) return own === section && pathname === '/tim' ? true : e.match.some((m) => pathname.startsWith(m));
    if (pathname === '/tim' && section === 'playbook') return false;
    if (pathname === '/tim' && section === 'rencana') return e.to === '/draft';
    return e.match.some((m) => pathname.startsWith(m));
  };
}

function NavGroup({ entry, active }: { entry: NavEntry & { items: NavItem[] }; active: boolean }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const show = () => {
    clearTimeout(timer.current);
    setOpen(true);
    entry.items.forEach((i) => prefetch(i.to));
  };
  // jeda kecil agar menu tidak tertutup saat kursor bergerak miring ke pilihan
  const hide = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  // layar sentuh tidak punya "kursor pergi": ketuk di luar menutup menu
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  return (
    <div
      ref={box}
      className={`nav-group${open ? ' nav-group--open' : ''}`}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && hide()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <Link to={entry.to} className={`nav-link${active ? ' active' : ''}`} onClick={() => setOpen(false)}>
        {entry.label}
      </Link>
      <button type="button" className="nav-caret" aria-label={`Pilihan ${entry.label}`} aria-expanded={open} onClick={show}>
        <ChevronDown size={14} aria-hidden />
      </button>
      {open && (
        <div className="nav-menu">
          {entry.items.map((i) => (
            <Link key={i.to} to={i.to} onClick={() => setOpen(false)}>
              <b>{i.label}</b>
              <small>{i.hint}</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function SiteNav() {
  const { pathname, search } = useLocation();
  const isActive = useActive();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);

  useEffect(() => setDrawer(false), [pathname, search]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
    <header className="site-nav">
      <div className="site-nav__in">
        <Link to="/" className="brand" aria-label="Coach Apy, ke halaman awal">
          <span className="brand__mark" aria-hidden />
          <span>Coach Apy</span>
        </Link>
        <nav className="site-nav__links" aria-label="Navigasi utama">
          {NAV.map((e) =>
            e.items ? (
              <NavGroup key={e.label} entry={{ ...e, items: e.items }} active={isActive(e)} />
            ) : (
              <Link key={e.label} to={e.to} className={`nav-link${isActive(e) ? ' active' : ''}`} onMouseEnter={() => prefetch(e.to)}>
                {e.label}
              </Link>
            ),
          )}
        </nav>
        <button type="button" className="nav-search" aria-label="Cari halaman" onClick={() => setPalette(true)}>
          <Search size={15} aria-hidden />
          <kbd>Ctrl K</kbd>
        </button>
        <button type="button" className="nav-toggle" aria-expanded={drawer} aria-controls="nav-drawer" onClick={() => setDrawer(!drawer)}>
          {drawer ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
          Menu
        </button>
      </div>
      {drawer && (
        <nav id="nav-drawer" className="nav-drawer" aria-label="Menu">
          {NAV.map((e) => (
            <div key={e.label}>
              <Link to={e.to} className="nav-drawer__top">
                {e.label}
              </Link>
              {e.items
                ?.filter((i) => i.to !== e.to)
                .map((i) => (
                  <Link key={i.to} to={i.to} className="nav-drawer__sub">
                    {i.label}
                  </Link>
                ))}
            </div>
          ))}
        </nav>
      )}
    </header>
    {/* di luar header: backdrop-filter membuat elemen fixed di dalamnya terkurung setinggi navbar */}
    <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="footer">
      <p>
        Powered by{' '}
        <a href="https://github.com/ridwaanhall/rone-arena-api" target="_blank" rel="noreferrer">
          Rone Arena API
        </a>{' '}
        · Game data © Moonton · API maintained by ridwaanhall / RoneAI · Unofficial project, not affiliated with or
        endorsed by Moonton
      </p>
      <p>
        Cadangan statistik ranked:{' '}
        <a href="https://mlbbhub.com" target="_blank" rel="noreferrer">
          MLBBHub
        </a>
        . Data pertandingan MPL dari{' '}
        <a href="https://liquipedia.net/mobilelegends" target="_blank" rel="noreferrer">
          Liquipedia
        </a>
        , dilisensikan{' '}
        <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">
          CC BY-SA 3.0
        </a>
        .
      </p>
      <nav className="footer__nav" aria-label="Navigasi footer">
        <Link to="/">Beranda</Link>
        <Link to="/draft">Draft Assistant</Link>
      </nav>
    </footer>
  );
}
