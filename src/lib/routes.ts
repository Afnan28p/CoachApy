// Pemuat halaman: tiap halaman jadi berkas terpisah, jadi halaman awal tidak mengunduh mesin draft dan papan.
export const loaders = {
  draft: () => import('../pages/DraftAssistant'),
  papanList: () => import('../pages/BoardList'),
  papan: () => import('../pages/BoardEditor'),
  scouting: () => import('../pages/Scouting'),
  latihan: () => import('../pages/DraftTrainer'),
  tim: () => import('../pages/TeamSpace'),
  rencana: () => import('../pages/PlanEditor'),
  playbook: () => import('../pages/PlayEditor'),
  scrim: () => import('../pages/ScrimEditor'),
  pemain: () => import('../pages/PlayerPool'),
  jadwal: () => import('../pages/Schedule'),
  statistik: () => import('../pages/PlayerStats'),
  lihat: () => import('../pages/SharedView'),
  lane: () => import('../pages/HeroLanes'),
};

/** Unduh lebih awal saat kursor mendekati menu, supaya pindah halaman terasa instan. */
export function prefetch(to: string) {
  const path = to.split('?')[0];
  if (path === '/draft') loaders.draft();
  else if (path === '/papan') loaders.papanList();
  else if (path === '/scouting') loaders.scouting();
  else if (path === '/latihan') loaders.latihan();
  else if (path === '/tim') loaders.tim();
  else if (path === '/jadwal') loaders.jadwal();
  else if (path === '/statistik') loaders.statistik();
  else if (path === '/lane-hero') loaders.lane();
}

/** Saat browser menganggur: unduh sisanya agar service worker menyimpannya untuk offline. Hormati mode hemat data. */
export function prefetchAllWhenIdle() {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const run = () => Object.values(loaders).forEach((l) => l().catch(() => {}));
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 6000 });
  else setTimeout(run, 3000);
}
