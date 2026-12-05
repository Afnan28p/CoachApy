# Coach Apy

Ruang kerja coach Mobile Legends. Berisi halaman awal (`/#/`), Draft Assistant (`/#/draft`: prediksi pick lawan, rekomendasi pick, Priority Pick), scouting tim MPL (`/#/scouting`), latihan draft melawan AI (`/#/latihan`), papan simulasi (`/#/papan`), dan workspace tim (`/#/tim`) berisi draft plan, playbook, catatan scrim, dan hero pool. Lihat `PRD — Prediksi Draft Hero Mobile Legends.md`.

## Menjalankan
```bash
npm install
npm run snapshot   # statistik ranked -> public/data (Rone Arena, cadangan MLBBHub)
npm run mpl        # data pro MPL (Liquipedia) -> data/pro.sqlite -> public/data/pro  (butuh LIQUIPEDIA_USER_AGENT)
npm run dev        # http://localhost:5173
npm test           # engine, adapter ranked, parser wikitext, database, klien Liquipedia
npm run build      # build statis ke dist/
npm run test:e2e   # uji regresi di browser sungguhan (Edge/Chrome), dibandingkan dengan e2e/baseline.json
node e2e/coaching.mjs  # uji alur workspace, papan, draft plan, link hanya-lihat (setelah npm run build)
npm run screens    # buat ulang tangkapan layar halaman awal ke public/screens
```
Node >= 22.13 (job MPL memakai `node:sqlite` bawaan; CI memakai Node 24).

## Sumber data
**Ranked** (`scripts/build-snapshot.mjs`, `scripts/lib/ranked.mjs`): Rone Arena sebagai sumber utama. Jika Rone gagal, 503, atau berstatus `limited`/`maintenance`, tier itu diambil dari MLBBHub (`--source=auto|rone|mlbbhub`). Snapshot mencatat `source`.
- MLBBHub hanya menerima tier `all`, `epic`, `legend`, `mythic`. Nilai lain (`honor`, `glory`) diam-diam dijawab sebagai `all`, jadi adapter menolaknya dan snapshot lama dipertahankan.
- MLBBHub tidak punya data sinergi: sinergi dibawa dari snapshot sebelumnya (`synergySource: carried`).
- Dropdown tier teratas bernama "Mythic Glory+ / Immortal" (data `glory`).

**Pro MPL** (`scripts/fetch-mpl.mjs`): API MediaWiki Liquipedia, wikitext lewat `action=query` (bukan `action=parse`), maks 1 request / 2 detik, gzip, halaman yang `revid`-nya tidak berubah dilewati. Disimpan ke SQLite (`pro_pages`, `pro_matches`, `pro_games`, `pro_picks`, `pro_bans`, `pro_draft_steps`) dengan upsert idempoten, lalu diekspor sebagai agregat per region-musim.

| Variabel | Fungsi |
| --- | --- |
| `LIQUIPEDIA_USER_AGENT` | **Wajib**, mis. `MLBBDraftAssistant/1.0 (kontak@domain.com)`; placeholder ditolak |
| `LIQUIPEDIA_API` | default `https://liquipedia.net/mobilelegends/api.php` |
| `MPL_REGIONS` | default `ID,PH,MY` |
| `MPL_SEASONS` | `latest:2` (default), `all`, atau `17,18` |
| `MPL_STAGES` | regex stage, default `Regular Season\|Playoffs` |
| `MPL_MIN_INTERVAL_MS` | default 2000 (tidak bisa di bawah 2000) |
| `PRO_DB_PATH` | default `data/pro.sqlite` |
| `RONE_API_BASE`, `MLBBHUB_API_BASE`, `RANKED_USER_AGENT` | konfigurasi sumber ranked |

Menjalankan MPL pertama kali:
```bash
# 1. lihat dulu hasil parse satu halaman (tanpa menulis DB)
LIQUIPEDIA_USER_AGENT="MLBBDraftAssistant/1.0 (kontak@domain.com)" node scripts/fetch-mpl.mjs --sample="MPL/Indonesia/Season 18/Regular Season"
# 2. ambil data (default: 2 musim terbaru per region); backfill penuh: MPL_SEASONS=all
LIQUIPEDIA_USER_AGENT="..." npm run mpl
```
Nama hero yang tidak dikenal dilaporkan di akhir job; tambahkan ke `ALIASES` di `scripts/lib/heroes.mjs` lalu jalankan ulang (nama lama dipulihkan otomatis).

**Urutan draft manual** (`npm run mpl:steps -- list|template <gameId>|import <file.json>|show <gameId>`): tabel `pro_draft_steps` diisi dari VOD, divalidasi terhadap pick/ban game itu. Saat ini hanya disimpan, belum dipakai prediksi.

## Tampilan
React + Vite + Tailwind. Token warna PRD ada di `tailwind.config.js`; kelas komponen (`.cut` untuk sudut potong, `.btn`, `.panel`) di `src/styles.css`. Warna latar `bg-base` sengaja tidak didaftarkan di `colors` karena akan bentrok dengan `text-base`.

`e2e/baseline.json` direkam dari UI sebelum perombakan dan hanya sah untuk data snapshot yang sama. Setelah snapshot diperbarui, rekam ulang dari versi yang sudah dipercaya: `node e2e/regression.mjs --record`.

## Workspace
Tanpa backend: semua tersimpan di `localStorage` kunci `ca:workspace` (`src/lib/workspace.ts`). Peran anggota hanya catatan, belum ada akun dan undangan. Pindah perangkat lewat "Unduh cadangan" dan "Pulihkan cadangan"; impor selalu menjadi tim baru.

Link hanya-lihat (`/#/lihat/<kode>`, `src/lib/share.ts`) memuat salinan papan atau rencana yang dikompres di dalam URL, jadi tidak butuh server. Isinya beku saat link dibuat dan divalidasi saat dibuka.

Papan: `src/lib/board.ts` (fungsi murni) dan `src/components/board/` (SVG + pointer events). Latar peta adalah `public/map/land-of-dawn-v2.webp`: gambar game dari pemilik proyek, utuh dan dipertajam dengan model EDSR, jadi gambarnya milik Moonton. Kanvas papan 2000 x 1334 mengikuti rasio foto; papan lama dikonversi otomatis (`migrateBoard`). Ini menyimpang dari aturan PRD; periksa izinnya sebelum situs dibuka untuk umum. `MapVector.tsx` adalah peta buatan sendiri yang dipakai bila gambar gagal dimuat, dan bisa menjadi pengganti penuh dengan mengembalikannya di `MapArt.tsx`.

## Jadwal, statistik, ekspor, PWA
Jadwal: `/#/jadwal`; pengingat lewat berkas `.ics` dengan alarm 1 jam (`src/lib/ics.ts`), karena tanpa server tidak ada notifikasi. Statistik pemain: `/#/statistik`, dihitung dari K/D/A yang diisi di catatan scrim (`src/lib/playerStats.ts`).

Ekspor: PNG papan (`src/lib/exportImage.ts`) dan PDF lewat dialog cetak dari tampilan hanya-lihat (`?cetak=1`; papan dicetak sebagai storyboard semua frame).

PWA: `public/manifest.webmanifest` dan `public/sw.js`. Service worker hanya didaftarkan di build produksi. Naikkan `VERSION` di `sw.js` bila strategi cache berubah. Ikon dibuat ulang dengan `node e2e/icons.mjs`.

## Performa dan interaksi
Tanpa library animasi: gerak memakai CSS (hanya `transform` dan `opacity`) dan sedikit JavaScript, dan semuanya mengikuti `prefers-reduced-motion`. Halaman dipecah per rute (`src/lib/routes.ts`): halaman awal tidak mengunduh mesin draft dan papan, menu mengunduh lebih awal saat kursor mendekat, dan sisanya diunduh saat browser menganggur agar tersedia offline (dilewati pada mode hemat data).

Ctrl+K membuka palet pencarian (`CommandPalette.tsx`); `toast()` di `Feedback.tsx` memberi notifikasi singkat.

## Lane hero
Rone Arena (`/heroes/positions`, `/academy/heroes/{hero}/lane`) hanya memberi daftar lane resmi tanpa persentase dan tanpa pembagian tier. Pemakaian nyata dihitung dari MPL: Liquipedia menulis pick urut lane (`t?h1` EXP, `t?h2` Jungle, `t?h3` Mid, `t?h4` Gold, `t?h5` Roam), lalu job MPL mengekspornya ke `public/data/pro/hero-lanes.json` beserta tingkat kecocokannya dengan lane resmi.

Aturan di `src/lib/lanes.ts`, ambang di `src/data/lane-config.json` (`minShare`, `minSample`, `flexBonus`). Mode Pro memakai data MPL bila sampelnya cukup; mode Ranked memakai lane resmi ditambah lane yang valid di MPL, sama untuk semua tier. Override manual di `/#/lane-hero` tersimpan di browser (`ca:lanes`) dan selalu menang.

## Scouting
`public/data/pro/pro-teams.json` dibuat oleh job MPL (`scripts/lib/pro-teams.mjs`); ekspor ulang tanpa jaringan: `node --no-warnings scripts/fetch-mpl.mjs --export-only`. Nama tim yang berbeda digabung lewat `TEAM_ALIASES`. Liquipedia tidak mencatat pemain per hero, jadi profil berhenti di tingkat tim.

## Struktur
- `src/lib/engine.ts` — prediksi (softmax), rekomendasi, Priority Pick, saran ban. Bobot: `ENEMY_WEIGHTS` / `OWN_WEIGHTS`; ambang meta: `CONTEST_THRESHOLD`, `TOP_BAN_COUNT`.
- `src/lib/pro.ts` — agregasi statistik pro (pick/ban/win rate) untuk mode "Pro MPL".
- `src/data/templates.json` — template draft (urutan ban/pick sebagai data).
- `.github/workflows/` — `snapshot.yml` (harian) dan `mpl.yml` (tiap 3 jam; set repository variable `LIQUIPEDIA_USER_AGENT`).

## Catatan
- Arti counter: `/counters` hero X → `sub_hero` = hero yang meng-counter X, `sub_hero_last` = hero yang di-counter X (sama di MLBBHub: `bestMatchups` / `worstMatchups`).
- Di mode Pro, pick rate = pick / game dan ban rate = ban / game yang punya data ban; win rate diberi prior 5 game agar sampel kecil tidak 0%/100%. Counter dan sinergi tetap dari ranked.
- Urutan `t1h1..t1h5` / `t1b1..t1b5` di Liquipedia belum terverifikasi sebagai urutan giliran draft.
- Data MPL: Liquipedia, CC BY-SA 3.0 (atribusi tampil di aplikasi saat mode Pro dipakai).
