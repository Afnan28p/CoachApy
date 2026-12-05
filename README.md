# Coach Apy

Ruang kerja coach **Mobile Legends: Bang Bang** berbasis web. Membantu coach dan pemain menyusun draft (prediksi pick lawan, rekomendasi pick, Priority Pick), mempelajari tim lawan dari data MPL, menggambar strategi di peta, dan mencatat latihan tim, semuanya dari browser tanpa akun dan tanpa server.

- Antarmuka berbahasa Indonesia, dirancang mobile-first (mulai lebar 360 px).
- Situs statis: cukup di-hosting di GitHub Pages, Netlify, atau Vercel.
- Data tim tersimpan di browser (`localStorage`) dan bisa dicadangkan ke berkas.
- Bisa dipasang sebagai aplikasi (PWA) dan tetap bisa dibuka saat offline.

![Draft Assistant](public/screens/draft-board.webp)

## Daftar isi
1. [Fitur](#fitur)
2. [Panduan penggunaan](#panduan-penggunaan)
3. [Instalasi dan menjalankan](#instalasi-dan-menjalankan)
4. [Sumber data](#sumber-data)
5. [Pembaruan data otomatis](#pembaruan-data-otomatis)
6. [Deploy](#deploy)
7. [Pengujian](#pengujian)
8. [Arsitektur](#arsitektur)
9. [Struktur proyek](#struktur-proyek)
10. [Catatan teknis](#catatan-teknis)
11. [Lisensi dan atribusi](#lisensi-dan-atribusi)

## Fitur

| Fitur | Rute | Keterangan |
| --- | --- | --- |
| Halaman awal | `/#/` | Ringkasan fitur dan data terbaru |
| Draft Assistant | `/#/draft` | Prediksi pick lawan, rekomendasi pick, Priority Pick, saran ban |
| Latihan draft | `/#/latihan` | Draft melawan AI yang memakai mesin prediksi yang sama |
| Scouting | `/#/scouting` | Profil tim MPL: hero favorit, ban, win rate |
| Lane hero | `/#/lane-hero` | Lane tiap hero dari data MPL, hero flex, override manual |
| Papan simulasi | `/#/papan` | Peta Land of Dawn untuk menggambar rotasi, dengan frame animasi |
| Workspace tim | `/#/tim` | Draft plan, playbook, catatan scrim, hero pool pemain |
| Jadwal | `/#/jadwal` | Jadwal scrim/turnamen dengan pengingat `.ics` |
| Statistik pemain | `/#/statistik` | K/D/A dan hero terbanyak dari catatan scrim |
| Tampilan hanya-lihat | `/#/lihat/<kode>` | Link berbagi papan/rencana tanpa server, bisa dicetak ke PDF |

| Papan simulasi | Playbook | Scouting |
| --- | --- | --- |
| ![Papan](public/screens/papan.webp) | ![Playbook](public/screens/playbook.webp) | ![Scouting](public/screens/scouting.webp) |

## Panduan penggunaan

### Draft Assistant
1. Di panel pengaturan pilih **template draft** (mis. MPL 10 ban), **sisi** (biru/merah), **tier** ranked atau **Pro MPL** sebagai sumber statistik, dan rentang hari.
2. Isi draft sesuai urutan giliran: klik hero di daftar untuk ban/pick. Tombol lane di slot pick mengganti lane hero tersebut.
3. Saat giliran lawan, panel hasil menampilkan **prediksi pick lawan** (peluang dalam persen). Saat giliran tim sendiri, panel menampilkan **rekomendasi pick** beserta alasannya (counter, sinergi, meta, lane yang masih kosong).
4. **Priority Pick**: banner di atas papan draft menandai hero meta yang sebaiknya segera diamankan. Label **DENY PICK** muncul bila hero itu juga dibutuhkan lawan, jadi mengambilnya sekaligus menutup pilihan mereka. Di daftar prediksi lawan, label **Kemungkinan snap pick** menandai hero prioritas yang masih cocok dengan lane kosong lawan.
5. Pilih mode **Draft sungguhan** (kamu satu tim, lawan diprediksi) atau **Latihan (2 tim)** (kamu mengisi kedua tim). Draft tersimpan otomatis di browser.
6. Centang **Batasi rekomendasi ke hero pool-ku** agar rekomendasi hanya berisi hero dari hero pool tim di workspace.

Daftar hero bisa disaring per lane. Badge **Flex N%** menandai hero yang dimainkan di lebih dari satu lane.

### Latihan draft
Pilih sisi dan tier, lalu lakukan draft melawan AI. AI memilih hero dari prediksi yang sama dengan Draft Assistant, jadi latihan ini sekaligus menguji kebiasaan draft melawan meta.

### Scouting
Pilih tim MPL (Indonesia, Filipina, Malaysia) untuk melihat hero yang paling sering mereka pick dan ban, win rate per hero, dan jumlah game. Data hanya sampai tingkat tim karena Liquipedia tidak mencatat pemain per hero.

### Lane hero
Menampilkan pembagian lane tiap hero (mis. Masha: Roam 63%, EXP 29%). Pilih mode **Ranked** atau **Pro MPL**. Jika data dianggap kurang tepat, ubah lane hero secara manual; override tersimpan di browser dan selalu dipakai mesin draft.

### Papan simulasi
1. Buat papan baru dari `/#/papan`.
2. Letakkan hero dan penanda di peta, gambar garis/panah bebas, dan tambahkan teks.
3. Tambah **frame** untuk menyusun rotasi langkah demi langkah, lalu putar sebagai animasi.
4. **Ekspor PNG** untuk gambar resolusi tinggi, atau **Bagikan** untuk membuat link hanya-lihat. Dari tampilan hanya-lihat, cetak semua frame sebagai storyboard PDF.

### Workspace tim
Buat tim, tambahkan anggota dan perannya, lalu kelola:
- **Draft plan**: rencana draft per lawan, bisa dibagikan sebagai link.
- **Playbook**: strategi yang memakai papan simulasi.
- **Catatan scrim**: hasil, draft, dan K/D/A tiap pemain (sumber halaman Statistik).
- **Hero pool**: hero andalan tiap pemain, dipakai opsi *Batasi rekomendasi ke hero pool-ku* di Draft Assistant.

Pindah perangkat lewat **Unduh cadangan** dan **Pulihkan cadangan** (impor selalu menjadi tim baru).

### Jadwal dan statistik
Tambahkan jadwal scrim atau turnamen, lalu unduh berkas `.ics` untuk dimasukkan ke kalender ponsel (alarm 1 jam sebelumnya). Halaman statistik merangkum performa pemain dari catatan scrim.

### Pintasan
- **Ctrl+K**: palet pencarian untuk membuka halaman, hero, tim, atau papan dengan cepat.
- Di ponsel, menu ada di tombol menu kanan atas. Pilih **Tambahkan ke layar utama** di browser untuk memasang sebagai aplikasi.

## Instalasi dan menjalankan

Kebutuhan: **Node.js 22.13 atau lebih baru** (job MPL memakai modul bawaan `node:sqlite`; CI memakai Node 24).

```bash
git clone https://github.com/Afnan28p/CoachApy.git
cd CoachApy
npm install
npm run dev        # buka http://localhost:5173
```

Data sudah tersedia di `public/data`, jadi aplikasi langsung bisa dipakai. Perintah lain:

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan Vite |
| `npm run build` | Cek tipe TypeScript lalu build statis ke `dist/` |
| `npm run preview` | Menjalankan hasil build secara lokal |
| `npm run snapshot` | Memperbarui statistik ranked ke `public/data` |
| `npm run mpl` | Memperbarui data MPL (butuh `LIQUIPEDIA_USER_AGENT`) |
| `npm run mpl:steps` | Mengelola urutan draft manual dari VOD |
| `npm test` | Unit test (Vitest) |
| `npm run test:e2e` | Build lalu uji browser (regresi + alur coaching) |
| `npm run screens` | Membuat ulang tangkapan layar halaman awal |

## Sumber data

### Ranked
`scripts/build-snapshot.mjs` (adapter di `scripts/lib/ranked.mjs`) mengambil pick rate, ban rate, win rate, counter, dan sinergi per tier.

- **Rone Arena** adalah sumber utama. Jika Rone gagal, 503, atau berstatus `limited`/`maintenance`, tier itu diambil dari **MLBBHub**. Pilih sumber dengan `--source=auto|rone|mlbbhub`; snapshot mencatat `source`.
- Rone membatasi jumlah request (HTTP 429). Jika muncul, jalankan dengan `--concurrency=1`. Opsi lain: `--ranks=epic,legend`.
- MLBBHub hanya menerima tier `all`, `epic`, `legend`, `mythic`. Nilai lain (`honor`, `glory`) diam-diam dijawab sebagai `all`, jadi adapter menolaknya dan snapshot lama dipertahankan.
- MLBBHub tidak punya data sinergi: sinergi dibawa dari snapshot sebelumnya (`synergySource: carried`).
- Dropdown tier teratas bernama "Mythic Glory+ / Immortal" (data `glory`).

### Pro MPL
`scripts/fetch-mpl.mjs` membaca wikitext Liquipedia lewat API MediaWiki (`action=query`, bukan `action=parse`), maksimal 1 request per 2 detik, dengan gzip. Halaman yang `revid`-nya tidak berubah dilewati. Hasilnya disimpan ke SQLite `data/pro.sqlite` (`pro_pages`, `pro_matches`, `pro_games`, `pro_picks`, `pro_bans`, `pro_draft_steps`) dengan upsert idempoten, lalu diekspor ke `public/data/pro/`:

- `pro-stats.json`: pick/ban/win per hero per region-musim (mode Pro MPL).
- `pro-teams.json`: profil tim untuk Scouting.
- `hero-lanes.json`: pemakaian lane per hero.

| Variabel | Fungsi |
| --- | --- |
| `LIQUIPEDIA_USER_AGENT` | **Wajib**, mis. `CoachApy/1.0 (kontak@domain.com)`; placeholder ditolak |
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
LIQUIPEDIA_USER_AGENT="CoachApy/1.0 (kontak@domain.com)" node scripts/fetch-mpl.mjs --sample="MPL/Indonesia/Season 18/Regular Season"
# 2. ambil data (default: 2 musim terbaru per region); backfill penuh: MPL_SEASONS=all
LIQUIPEDIA_USER_AGENT="..." npm run mpl
# ekspor ulang JSON dari database tanpa jaringan
node --no-warnings scripts/fetch-mpl.mjs --export-only
```
Nama hero yang tidak dikenal dilaporkan di akhir job. Tambahkan ke `ALIASES` di `scripts/lib/heroes.mjs` lalu jalankan ulang (nama lama dipulihkan otomatis). Nama tim yang berbeda digabung lewat `TEAM_ALIASES`.

**Urutan draft manual** (`npm run mpl:steps -- list|template <gameId>|import <file.json>|show <gameId>`): tabel `pro_draft_steps` diisi dari VOD dan divalidasi terhadap pick/ban game itu. Saat ini hanya disimpan, belum dipakai prediksi.

## Pembaruan data otomatis

Dua workflow GitHub Actions di `.github/workflows/` memperbarui data lalu meng-commit hasilnya ke repo:

| Workflow | Jadwal | Isi |
| --- | --- | --- |
| `snapshot.yml` | setiap hari 02:00 UTC (09:00 WIB) | statistik ranked semua tier |
| `mpl.yml` | setiap 3 jam | data MPL, scouting, lane hero |

Pengaturan yang dibutuhkan di GitHub:
1. **Settings → Actions → General → Workflow permissions**: pilih *Read and write permissions*.
2. **Settings → Secrets and variables → Actions → Variables**: tambahkan `LIQUIPEDIA_USER_AGENT` berisi nama aplikasi dan kontak, mis. `CoachApy/1.0 (https://github.com/Afnan28p/CoachApy; email-anda)`. Tanpa variabel ini job MPL berhenti.

Keduanya juga bisa dijalankan manual dari tab **Actions → Run workflow**. Data di situs ikut berubah hanya jika situs di-deploy ulang setelah commit data.

## Deploy

Hasil `npm run build` di folder `dist/` adalah situs statis. Rute memakai hash (`/#/draft`), jadi tidak perlu aturan rewrite di server.

- **GitHub Pages**: buat workflow yang menjalankan `npm ci && npm run build` lalu mengunggah `dist/` dengan `actions/upload-pages-artifact` dan `actions/deploy-pages`. `base: './'` di `vite.config.ts` membuat situs tetap jalan di subfolder seperti `https://<user>.github.io/CoachApy/`.
- **Netlify / Vercel**: build command `npm run build`, output directory `dist`.

Service worker (PWA) hanya aktif di build produksi. Naikkan `VERSION` di `public/sw.js` bila strategi cache berubah agar pengguna mendapat versi baru.

## Pengujian

```bash
npm test                 # unit test: mesin draft, lane, parser wikitext, database, klien Liquipedia, workspace
npm run test:e2e         # build + uji regresi browser + alur coaching
node e2e/coaching.mjs    # hanya alur coaching (setelah npm run build)
node e2e/regression.mjs --record   # rekam ulang baseline setelah data diperbarui
```

Uji browser memakai `puppeteer-core` dengan Edge/Chrome yang sudah terpasang. `e2e/baseline.json` hanya sah untuk data snapshot yang sama, jadi rekam ulang setelah snapshot diperbarui (dari versi yang sudah dipercaya). Angka yang diuji `e2e/coaching.mjs` dibaca dari berkas data, sehingga tetap lolos setelah data berubah.

## Arsitektur

**Stack**: React 18, Vite 5, TypeScript (strict), Tailwind CSS 3, React Router (HashRouter), ikon `lucide-react`. Tanpa backend dan tanpa library animasi.

**Mesin draft** (`src/lib/engine.ts`), heuristik dan bisa dijelaskan:
- **Prediksi pick lawan**: skor tiap hero dari meta (pick/ban rate), win rate, counter terhadap pick kita, sinergi dengan pick lawan, dan kebutuhan lane, lalu diubah menjadi peluang dengan softmax. Bobotnya berubah per nomor pick (`ENEMY_WEIGHTS`): pick awal lebih mengikuti meta, pick akhir lebih mengikuti counter dan lane.
- **Rekomendasi pick** (`OWN_WEIGHTS`): a1 counter terhadap hero lawan yang sudah terkunci, a2 counter terhadap prediksi pick lawan, a3 sinergi, a4 meta, a5 risiko di-counter, a6 Priority Pick, ditambah bonus hero flex.
- **Priority Pick**: hero meta (diperebutkan di atas `CONTEST_THRESHOLD` atau termasuk `TOP_BAN_COUNT` ban teratas) yang masih cocok dengan lane kosong. Diberi label *DENY PICK* bila lawan juga membutuhkannya, dan *Kemungkinan snap pick* di prediksi lawan.
- **Lane**: penugasan lane probabilistik (`laneState`) dari profil lane di `src/lib/lanes.ts`.

**Lane hero**: Rone Arena hanya memberi daftar lane resmi tanpa persentase. Pemakaian nyata dihitung dari MPL karena Liquipedia menulis pick urut lane (`t?h1` EXP, `t?h2` Jungle, `t?h3` Mid, `t?h4` Gold, `t?h5` Roam); kecocokannya dengan lane resmi sekitar 91%. Ambang ada di `src/data/lane-config.json` (`minShare`, `minSample`, `flexBonus`). Mode Pro memakai data MPL bila sampel cukup; mode Ranked memakai lane resmi ditambah lane yang valid di MPL. Override manual (`ca:lanes`) selalu menang.

**Penyimpanan**: workspace di `localStorage` kunci `ca:workspace` (`src/lib/workspace.ts`). Peran anggota hanya catatan; belum ada akun dan undangan.

**Link berbagi** (`src/lib/share.ts`): isi papan/rencana dikompres (gzip + base64url) di dalam URL `/#/lihat/<kode>`, jadi tidak butuh server. Isinya beku saat link dibuat dan divalidasi saat dibuka.

**Papan** (`src/lib/board.ts` berisi fungsi murni, `src/components/board/` berisi SVG + pointer events): kanvas 2000 x 1334 mengikuti rasio foto peta. Foto peta dirender sebagai lapisan `<img>` terpisah agar menggambar tetap 60 fps, dan disisipkan ke SVG saat ekspor PNG (3072 x 2049). Papan dari versi lama dikonversi otomatis (`migrateBoard`).

**Performa**: halaman dipecah per rute (`src/lib/routes.ts`). Halaman awal tidak mengunduh mesin draft dan papan; menu mengunduh lebih awal saat kursor mendekat, dan sisanya diunduh saat browser menganggur agar tersedia offline (dilewati pada mode hemat data). Animasi hanya memakai `transform` dan `opacity`, dan mengikuti `prefers-reduced-motion`.

**Tampilan**: token warna di `tailwind.config.js`; kelas komponen (`.cut` untuk sudut potong, `.btn`, `.panel`) di `src/styles.css`. Warna latar `bg-base` sengaja tidak didaftarkan di `colors` karena akan bentrok dengan `text-base`.

## Struktur proyek

```
.github/workflows/   snapshot.yml (ranked harian), mpl.yml (MPL tiap 3 jam)
data/pro.sqlite      database MPL (sumber ekspor public/data/pro)
e2e/                 uji browser, baseline regresi, pembuat ikon dan screenshot
public/
  data/              snapshot ranked per tier, heroes.json, manifest.json
  data/pro/          pro-stats.json, pro-teams.json, hero-lanes.json
  map/               gambar peta papan
  screens/           tangkapan layar halaman awal
  manifest.webmanifest, sw.js   PWA
scripts/
  build-snapshot.mjs ambil data ranked
  fetch-mpl.mjs      ambil data MPL
  draft-steps.mjs    urutan draft manual
  lib/               adapter ranked, klien Liquipedia, parser wikitext, alias hero/tim
src/
  pages/             satu berkas per halaman (DraftAssistant, BoardEditor, Scouting, ...)
  components/        SiteChrome (navbar), CommandPalette, DraftBoard, HeroPicker, board/
  lib/               engine, lanes, pro, scouting, aiDraft, board, workspace, share, ics,
                     playerStats, exportImage, routes (+ unit test *.test.ts)
  data/              templates.json (urutan ban/pick), lane-config.json
```

## Catatan teknis
- Arti counter: `/counters` hero X → `sub_hero` = hero yang meng-counter X, `sub_hero_last` = hero yang di-counter X (sama di MLBBHub: `bestMatchups` / `worstMatchups`).
- Di mode Pro, pick rate = pick / game dan ban rate = ban / game yang punya data ban; win rate diberi prior 5 game agar sampel kecil tidak 0%/100%. Counter dan sinergi tetap dari ranked.
- Urutan `t1h1..t1h5` / `t1b1..t1b5` di Liquipedia adalah urutan lane, bukan urutan giliran draft.
- Jadwal tidak punya notifikasi push karena tanpa server; pengingat memakai alarm di berkas `.ics`.
- Ikon PWA dibuat ulang dengan `node e2e/icons.mjs`.

## Lisensi dan atribusi
- Kode: [MIT](LICENSE).
- Data MPL dari [Liquipedia](https://liquipedia.net/mobilelegends), lisensi CC BY-SA 3.0 (atribusi tampil di aplikasi saat mode Pro dipakai).
- Statistik ranked dari Rone Arena dan MLBBHub.
- Mobile Legends: Bang Bang, nama hero, dan gambar peta adalah milik Moonton. Latar papan (`public/map/land-of-dawn-v2.webp`) adalah gambar game yang dipertajam; periksa izinnya sebelum situs dibuka untuk umum. Peta buatan sendiri (`src/components/board/MapVector.tsx`) dipakai bila gambar gagal dimuat dan bisa menjadi pengganti penuh lewat `MapArt.tsx`.
- Proyek ini tidak berafiliasi dengan Moonton.
