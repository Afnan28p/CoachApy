import { Suspense, lazy, useEffect } from 'react';
import { HashRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { PageBoundary, PageSkeleton, Toaster } from './components/Feedback';
import { SiteFooter, SiteNav } from './components/SiteChrome';
import { loaders } from './lib/routes';
import Landing from './pages/Landing';

const DraftAssistant = lazy(loaders.draft);
const BoardList = lazy(loaders.papanList);
const BoardEditor = lazy(loaders.papan);
const Scouting = lazy(loaders.scouting);
const DraftTrainer = lazy(loaders.latihan);
const TeamSpacePage = lazy(loaders.tim);
const PlanEditor = lazy(loaders.rencana);
const PlayEditor = lazy(loaders.playbook);
const ScrimEditor = lazy(loaders.scrim);
const PlayerPool = lazy(loaders.pemain);
const Schedule = lazy(loaders.jadwal);
const PlayerStats = lazy(loaders.statistik);
const SharedView = lazy(loaders.lihat);
const HeroLanesPage = lazy(loaders.lane);

function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0); // jangan dikembalikan: browser baru mengembalikan Promise, bukan cleanup
  }, [pathname]);
  return (
    <>
      <SiteNav />
      <PageBoundary resetKey={pathname}>
        <Suspense fallback={<PageSkeleton />}>
          <div key={pathname} className="page-in">
            <Outlet />
          </div>
        </Suspense>
      </PageBoundary>
      <SiteFooter />
      <Toaster />
    </>
  );
}

/** HashRouter: situs statis tidak butuh aturan rewrite di server. */
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Landing />} />
          <Route path="draft" element={<DraftAssistant />} />
          <Route path="tim" element={<TeamSpacePage />} />
          <Route path="papan" element={<BoardList />} />
          <Route path="papan/:id" element={<BoardEditor />} />
          <Route path="rencana/:id" element={<PlanEditor />} />
          <Route path="lihat/:code" element={<SharedView />} />
          <Route path="scouting" element={<Scouting />} />
          <Route path="latihan" element={<DraftTrainer />} />
          <Route path="playbook/:id" element={<PlayEditor />} />
          <Route path="scrim/:id" element={<ScrimEditor />} />
          <Route path="pemain/:id" element={<PlayerPool />} />
          <Route path="jadwal" element={<Schedule />} />
          <Route path="statistik" element={<PlayerStats />} />
          <Route path="lane-hero" element={<HeroLanesPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
