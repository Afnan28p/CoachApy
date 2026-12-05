# PRD — Prediksi Draft Hero Mobile Legends

Nov 4, 2026 · @Afnan · **Revisi 2: menambahkan fitur Priority Pick** (bagian yang berubah ditandai 🆕)

## Ringkasan

Produk ini adalah **Draft Assistant**: website yang, selama fase draft Mobile Legends, menebak 3 sampai 5 hero yang paling mungkin dipick lawan berikutnya, lalu merekomendasikan hero yang sebaiknya kamu pick sebagai jawaban (counter + sinergi + isi role yang kosong). 🆕 Website juga memberi tahu saat **hero meta lolos ban** ("Priority Pick") supaya pengguna bisa langsung mengambilnya sebelum lawan. Hanya fitur draft ini yang masuk MVP; statistik hero, build, dan analisis match lain sengaja di luar scope.

**Masalah.** Saat draft, pemain hanya punya sekitar 30 detik per giliran. Mereka sering pick hero favorit tanpa memperhitungkan hero lawan, atau baru sadar lawan punya counter setelah draft terkunci. 🆕 Mereka juga sering melewatkan hero meta kuat yang kebetulan lolos ban, lalu hero itu diambil lawan.

**Tujuan MVP**

1. Pengguna bisa memasukkan ban dan pick kedua tim secara manual dalam urutan draft yang benar, cukup cepat untuk dipakai di HP selama draft berjalan (< 3 detik per input).
2. Setiap kali giliran lawan, website menampilkan prediksi top 5 hero lawan beserta alasannya (meta, role kosong, sinergi, counter ke tim kita).
3. Setiap kali giliran kita, website menampilkan rekomendasi top 5 hero dengan skor dan alasan, yang memperhitungkan pick lawan yang sudah ada dan yang diprediksi.
4. 🆕 Saat ada hero meta yang lepas (belum diban dan belum dipick), website menampilkannya sebagai Priority Pick di giliran kita, menandainya sebagai kemungkinan snap pick di prediksi lawan, dan memprioritaskannya di saran ban.

**Bukan tujuan (non-goals) MVP:** membaca layar game otomatis, rekomendasi build/emblem, analisis replay, fitur sosial, dan aplikasi mobile native.

## Cara kerja draft Mobile Legends

Prediksi hanya akurat kalau model memahami urutan draft: siapa ban, siapa pick, dan berapa hero yang tersisa untuk tiap role. Bagian ini merangkum aturan yang harus dimodelkan produk.

**Komposisi tim.** Setiap tim memilih 5 hero dan, di meta saat ini, hampir selalu mengisi 5 lane: EXP lane, Mid lane, Gold lane, Jungle, dan Roam. Setiap hero punya role resmi (Tank, Fighter, Assassin, Mage, Marksman, Support) dan satu atau lebih lane yang umum. Satu hero tidak bisa dipick dua kali dalam satu match, dan hero yang diban tidak bisa dipick siapa pun.

**Urutan draft turnamen (format MPL, 10 ban).** Ini urutan yang paling stabil dan jadi template default produk:

| Fase | Urutan giliran | Catatan |
| --- | --- | --- |
| Ban fase 1 | Biru, Merah, Biru, Merah, Biru, Merah | 3 ban per tim, menargetkan hero meta/OP |
| Pick fase 1 | Biru 1 · Merah 1, 2 · Biru 2, 3 · Merah 3 | First pick biasanya hero paling kuat yang lolos ban |
| Ban fase 2 | Merah, Biru, Merah, Biru | 2 ban per tim, menargetkan role yang belum dipilih lawan |
| Pick fase 2 | Merah 4 · Biru 4, 5 · Merah 5 | Last pick (Merah 5) adalah posisi counter-pick paling kuat |

**Draft ranked.** Mode ranked memakai pola pick bergantian yang serupa (1-2-2-2-2-1), tetapi jumlah ban bergantung pada tier (tier tinggi memakai 10 ban, tier rendah lebih sedikit) dan detailnya berubah antar patch. Karena itu produk menyimpan urutan draft sebagai **template yang bisa dikonfigurasi**, bukan hard-code. Urutan ranked yang tepat untuk patch saat ini perlu diverifikasi langsung di dalam game sebelum rilis.

**Pola yang dipakai untuk menebak pick lawan**

- **Meta priority.** Hero dengan ban rate dan pick rate tinggi di tier tersebut adalah kandidat pertama yang dipick bila lolos ban.
- 🆕 **Snap pick.** Hero meta yang lolos ban (lepas) hampir selalu langsung diambil oleh tim yang mendapat giliran berikutnya, selama hero itu cocok dengan lane yang masih kosong. Pola ini diberi bonus tersendiri di prediksi.
- **Role yang masih kosong.** Setelah 3 pick, lawan hampir pasti mencari hero untuk lane yang belum terisi. Ini filter terkuat di pick fase 2.
- **Sinergi.** Lawan cenderung melengkapi hero yang sudah mereka pick (contoh pola: tank inisiator + mage burst area).
- **Counter-pick.** Tim yang pick belakangan cenderung memilih hero yang meng-counter hero kita yang sudah terkunci.
- **Flex pick.** Hero yang bisa main di dua lane sering dipick lebih awal untuk menyembunyikan komposisi; prediksi lane-nya harus berupa probabilitas, bukan satu nilai.

**Pola untuk rekomendasi pick kita**

- 🆕 Hero meta yang lepas: ambil lebih dulu bila cocok dengan lane kosong tim, karena nilainya tinggi dan lawan bisa mengambilnya di giliran berikutnya (Priority Pick). Mengambil hero yang dibutuhkan lawan juga mencegah lawan memakainya (Deny Pick).
- Pick awal: utamakan hero meta yang sulit di-counter dan fleksibel.
- Pick tengah: isi role kosong sambil menambah sinergi dengan tim sendiri.
- Pick akhir: maksimalkan counter terhadap hero lawan yang sudah terkunci, karena lawan tidak bisa membalas lagi.

## Pengguna dan user stories

Pengguna utama adalah pemain ranked solo/duo tier Epic sampai Mythic Glory yang membuka website di HP atau laptop sambil draft. Pengguna kedua adalah tim amatir/turnamen kampus yang menyiapkan draft sebelum pertandingan.

| ID | Sebagai | Saya ingin | Supaya |
| --- | --- | --- | --- |
| US-1 | pemain ranked | memilih tier, sisi (Biru/Merah), dan urutan pick saya | urutan draft di website sama dengan di game |
| US-2 | pemain ranked | memasukkan ban dan pick dengan mencari nama hero atau tap ikon | input selesai dalam hitungan detik |
| US-3 | pemain ranked | melihat 5 hero yang paling mungkin dipick lawan berikutnya beserta persentasenya | saya bisa ban atau menyiapkan counter |
| US-4 | pemain ranked | melihat 5 rekomendasi hero untuk lane saya beserta alasannya | saya pick hero yang tidak mudah di-counter |
| US-5 | pemain ranked | membatasi rekomendasi ke hero yang saya kuasai | rekomendasi realistis untuk saya mainkan |
| US-6 | kapten tim | mensimulasikan draft lengkap untuk kedua tim (mode latihan) | strategi ban/pick siap sebelum match |
| US-7 | pemain | membatalkan input terakhir (undo) | salah tap tidak merusak draft |
| 🆕 US-8 | pemain ranked | diberi tahu saat hero meta lolos ban | saya langsung mengambilnya sebelum lawan |

## Sumber data: Rone Arena API

Semua data hero berasal dari [Rone Arena API](https://github.com/ridwaanhall/rone-arena-api) (base URL `https://arena.rone.dev`, dokumentasi di [/api/docs](https://arena.rone.dev/api/docs)). API ini memberi statistik agregat ranked per hero (win, pick, ban rate, counter, sinergi), tetapi **tidak** memberi urutan draft per match. Artinya model MVP berbasis skor heuristik dari statistik agregat, bukan model sequence yang dilatih dari riwayat draft.

| Endpoint | Data yang dipakai | Dipakai untuk |
| --- | --- | --- |
| `GET /api/heroes` | Daftar hero, ID, nama, ikon | Katalog hero, pencarian, ikon draft board |
| `GET /api/heroes/positions?role=&lane=` | Role (tank, fighter, assassin, mage, marksman, support) dan lane (exp, mid, roam, jungle, gold) per hero | Fitur "role kosong", probabilitas lane, 🆕 jumlah lane umum untuk Fleksibilitas |
| `GET /api/heroes/rank?days=&rank=&sort_field=` | Win rate, pick rate (appearance), ban rate per hero; filter hari (1, 3, 7, 15, 30) dan tier (all, epic, legend, mythic, honor, glory) | Skor meta priority, 🆕 Contest Rate, daftar hero meta, dan Priority Score |
| `GET /api/heroes/{hero}/counters?days=&rank=` | Daftar hero counter beserta `increase_win_rate` | Skor counter (siapa mengalahkan siapa) |
| `GET /api/heroes/{hero}/compatibility?days=&rank=` | `sub_hero` (sinergi positif) dan `sub_hero_last` (sinergi negatif) beserta `increase_win_rate` | Skor sinergi dalam satu tim |
| `GET /api/heroes/{hero}/relations` | Daftar kurasi `assist`, `strong`, `weak` | Cadangan ketika data statistik kosong, dan teks alasan |
| `GET /api/academy/heroes/{hero}/lane` | Distribusi lane per hero | Probabilitas flex pick |
| `GET /api/academy/meta/version` | Versi patch game | Menandai data dan cache per patch |
| `GET /api/user/heroes/frequent` (butuh login VC + JWT) | Hero yang sering dimainkan pengguna | Fase 2: filter hero pool pengguna (US-5) |

**Batasan yang harus ditangani**

- **Tidak ada data draft per match.** Endpoint esports MPL (`/api/esports/{id|ph|my}/matches/...`) hanya memuat hero final per pemain dan pemenang game, tanpa ban dan tanpa urutan pick. Data ini bisa dipakai nanti sebagai dataset evaluasi pick turnamen, bukan untuk melatih urutan draft.
- **API tidak resmi.** Rone Arena adalah proyek komunitas, bukan Moonton. Server bisa berstatus `limited` atau `maintenance`, dan endpoint hero bisa mengembalikan 503 bila sedang tidak tersedia. Website wajib memakai cache sendiri dan tetap berfungsi dengan snapshot terakhir.
- **Volume panggilan.** Counter dan compatibility diambil per hero, jadi sekitar 130 hero × 2 endpoint × beberapa tier. Data ini diambil terjadwal (batch harian) di backend, bukan saat pengguna sedang draft. 🆕 Priority Pick tidak menambah panggilan: daftar hero meta dan Priority Score dihitung di browser dari snapshot `/heroes/rank` yang sudah ada.
- **Lisensi BSD 3-Clause.** Footer website wajib mencantumkan atribusi: "Powered by Rone Arena API · Game data © Moonton · API maintained by ridwaanhall / RoneAI · Unofficial project, not affiliated with or endorsed by Moonton".

## Spesifikasi fitur

Fitur terdiri dari satu layar **Draft Board** dengan dua panel hasil: "Prediksi pick lawan" dan "Rekomendasi untukmu". Keduanya dihitung ulang setiap kali ada input baru, di browser, dalam < 200 ms.

### Alur pengguna

1. Pengguna memilih **template draft** (Ranked 10 ban, Ranked 6 ban, Turnamen MPL), **tier** (Epic sampai Glory), **sisi** (Biru/Merah), dan **lane yang ia mainkan**.
2. Draft board menyorot giliran aktif (contoh: "Merah – Pick 2"). Pengguna mencari hero (nama atau ikon) lalu tap untuk mengisi slot. Hero yang sudah diban/dipick otomatis abu-abu.
3. Saat giliran **lawan**, panel prediksi menampilkan top 5 hero lawan dengan persentase dan 1 sampai 2 alasan singkat. 🆕 Hero meta lepas yang masuk top 5 diberi label "Kemungkinan snap pick".
4. Saat giliran **kita**, panel rekomendasi menampilkan top 5 hero untuk lane pengguna (bisa diganti ke "semua lane"), lengkap dengan skor dan alasan. 🆕 Jika ada hero meta lepas yang cocok, banner "PRIORITY PICK" tampil di atas daftar.
5. Selama fase ban, panel menampilkan "Saran ban": 🆕 hero meta lepas dengan Priority Score tertinggi (lihat bagian Priority Pick).
6. Draft selesai: ringkasan komposisi kedua tim (role terisi, counter matchup per lane). Draft tersimpan lokal untuk dilihat lagi.

### 🆕 Priority Pick (hero meta lepas)

**Definisi**

- **Contest Rate** hero = pick rate + ban rate, pada tier dan rentang data yang dipilih (default 7 hari), dari `/heroes/rank`.
- **Hero meta**: hero dengan Contest Rate ≥ 40%, **atau** hero yang masuk top 10 ban rate di tier dan rentang data itu. Daftar dihitung ulang setiap kali tier atau rentang data berubah.
- **Lepas**: hero meta yang belum diban dan belum dipick siapa pun pada giliran yang sedang berjalan. `IsLepas(h)` bernilai 1 bila lepas, selain itu 0.
- **Priority Score** per hero meta:

```latex
PriorityScore(h) = ContestRate(h) \times (WinRate(h) - 50\%) \times Fleksibilitas(h)
```

```latex
Fleksibilitas(h) = 1 + 0{,}25 \times (\text{jumlah lane umum } h - 1)
```

Jumlah lane umum diambil dari `/heroes/positions`: hero 1 lane bernilai 1,0; 2 lane 1,25; 3 lane 1,5.

**Catatan penerapan.** Hero dengan win rate ≤ 50% menghasilkan Priority Score ≤ 0, sehingga tidak pernah memicu banner, bonus, atau urutan teratas saran ban. Di dalam rumus skor (S_kita, S_lawan), Priority Score dinormalisasi dengan membaginya dengan nilai maksimum di daftar meta (hasil 0 sampai 1, nilai negatif dianggap 0) agar skalanya sebanding dengan komponen lain.

**Perilaku di giliran kita (pick)**

- Kandidat Priority Pick: hero meta lepas, Priority Score > 0, dan bisa mengisi lane yang masih kosong di tim kita. Bila ada beberapa kandidat, banner menampilkan yang Priority Score-nya tertinggi.
- **Banner "PRIORITY PICK"** tampil di atas daftar rekomendasi bila kandidat cocok dengan lane pengguna (atau pengguna memilih "semua lane"). Isi banner: hero, Contest Rate, win rate, dan alasan singkat, misalnya "Lolos ban, contest 72%". Hero ini otomatis menjadi rekomendasi #1.
- **Pengecualian counter.** Jika hero kandidat sangat ter-counter oleh pick lawan yang sudah terkunci (Counter terburuk terhadap satu hero lawan < −3% win rate), hero tidak dijadikan #1. Yang tampil adalah **peringatan** (contoh: "Hero meta lepas, tapi di-counter Fanny −4,1%"), bukan banner.
- **Untuk rekan setim.** Jika kandidat tidak cocok dengan lane pengguna tetapi cocok dengan lane kosong rekan setim, tampilkan "Priority pick untuk tim (lane X)". Kartu ini terpisah dan tidak mengubah daftar rekomendasi pengguna.
- **DENY PICK.** Jika lawan masih punya pick tersisa dan hero meta lepas itu cocok untuk lane kosong lawan, hero diberi label "DENY PICK": ambil hero ini agar tidak jatuh ke lawan. Label bisa muncul bersama banner. Pada last pick (lawan tidak punya pick tersisa) label tidak ditampilkan.

**Perilaku di giliran lawan**

- Hero meta lepas mendapat bonus besar di prediksi (lihat model prediksi) dan diberi label **"Kemungkinan snap pick"** bila masuk top 5 prediksi. Untuk prediksi lawan, `IsLepas(h)` hanya bernilai 1 bila hero juga bisa mengisi lane yang masih kosong di tim lawan.

**Perilaku di fase ban**

- "Saran ban" diurutkan dari Priority Score tertinggi di antara hero meta yang masih lepas.
- Di **ban fase 2**, hero meta lepas yang mengisi lane kosong lawan didahulukan, baru diurutkan berdasarkan Priority Score.
- Jika tidak ada hero meta lepas, saran ban kembali memakai urutan berbasis prediksi pick lawan.

### Model prediksi pick lawan

Untuk setiap hero *h* yang belum diban/dipick, hitung skor lalu ubah menjadi probabilitas dengan softmax:

```latex
S_{lawan}(h) = w_1 \cdot Meta(h) + w_2 \cdot RoleFit(h) + w_3 \cdot Sinergi(h, PickLawan) + w_4 \cdot Counter(h, PickKita) + w_5 \cdot PriorityScore(h) \cdot IsLepas(h)
```

```latex
P(h) = \frac{e^{S(h)/T}}{\sum_{j} e^{S(j)/T}}
```

| Komponen | Cara hitung dari API | Catatan |
| --- | --- | --- |
| Meta(h) | Gabungan ternormalisasi dari pick rate + ban rate + win rate hero di tier yang dipilih (`/heroes/rank`, 7 hari) | Bobot terbesar di pick fase 1 |
| RoleFit(h) | Probabilitas hero mengisi lane yang belum terisi oleh tim lawan (`/heroes/positions`, `/academy/heroes/{hero}/lane`); 0 jika semua lane hero sudah terisi | Bobot terbesar di pick fase 2 |
| Sinergi(h, PickLawan) | Rata-rata `increase_win_rate` hero *h* di `compatibility` terhadap hero yang sudah dipick lawan, dikurangi sinergi negatif (`sub_hero_last`) |  |
| Counter(h, PickKita) | Rata-rata `increase_win_rate` hero *h* sebagai counter terhadap hero kita (`/counters` hero kita) | Naik di pick akhir lawan |
| 🆕 PriorityScore(h) · IsLepas(h) | Priority Score ternormalisasi (0 sampai 1) dari `/heroes/rank` dan `/heroes/positions`; `IsLepas` dari status draft | Bonus snap pick; bobot w5 besar di pick 1 sampai 3 lawan dan turun setelahnya |

Bobot w1 sampai w5 dan suhu T bergantung pada fase draft (pick ke-1 sampai ke-5). Nilai awal ditetapkan manual, lalu dikalibrasi (lihat Metrik sukses).

### Model rekomendasi pick kita

Untuk setiap hero kandidat *c* di lane pengguna:

```latex
S_{kita}(c) = a_1 \cdot Counter(c, PickLawan) + a_2 \cdot \sum_{h} P(h) \cdot Counter(c, h) + a_3 \cdot Sinergi(c, PickKita) + a_4 \cdot Meta(c) - a_5 \cdot Risiko(c) + a_6 \cdot PriorityScore(c) \cdot IsLepas(c)
```

- **Counter(c, PickLawan)**: seberapa kuat *c* melawan hero lawan yang sudah terkunci.
- **Counter terhadap prediksi**: counter terhadap top 5 prediksi lawan, dibobot probabilitasnya. Ini membuat rekomendasi tetap berguna di pick awal.
- **Sinergi(c, PickKita)**: kecocokan dengan hero tim sendiri dari `compatibility`.
- **Risiko(c)**: peluang lawan masih bisa meng-counter *c* (hero counter *c* yang belum diban/dipick dan lawan masih punya giliran). Bernilai 0 pada last pick.
- 🆕 **PriorityScore(c) · IsLepas(c)**: bonus untuk hero meta yang lepas. Bobot **a6 paling besar di pick 1 sampai 3 dan turun di pick 4 sampai 5**, saat counter lebih penting. Aturan banner dan pengecualian counter di atas berlaku di atas skor ini: hero banner dipaksa ke #1 kecuali kena pengecualian counter.
- **Filter keras**: hero harus bisa mengisi lane yang dipilih pengguna; opsional dibatasi ke hero pool pengguna (fase 2).

### Tampilan alasan

Setiap hasil wajib punya alasan yang bisa dibaca, diambil dari komponen skor terbesar. Contoh format: "Counter Fanny (+4,1% win rate)", "Lawan belum punya Roam", "Sinergi dengan Tigreal". 🆕 Untuk Priority Pick: "Lolos ban, contest 72%". Persentase prediksi ditampilkan dibulatkan, bukan desimal panjang.

### Kebutuhan fungsional

- [ ] F-1 Template draft yang bisa dikonfigurasi (urutan ban/pick sebagai data JSON)
- [ ] F-2 Draft board dengan giliran aktif, pencarian hero, undo, dan reset
- [ ] F-3 Prediksi top 5 pick lawan dengan probabilitas dan alasan
- [ ] F-4 Rekomendasi top 5 pick kita per lane dengan skor dan alasan
- [ ] F-5 Saran ban di fase ban 🆕 (diurutkan dari Priority Score hero meta lepas; di ban fase 2 mendahulukan lane kosong lawan)
- [ ] F-6 Ringkasan draft dan penyimpanan lokal riwayat draft
- [ ] F-7 Pemilihan tier dan rentang data (default 7 hari)
- [ ] F-8 Indikator "data terakhir diperbarui" dan versi patch
- [ ] 🆕 F-9 Banner Priority Pick (termasuk peringatan counter dan kartu "Priority pick untuk tim (lane X)")
- [ ] 🆕 F-10 Label Deny Pick di rekomendasi
- [ ] 🆕 F-11 Label "Kemungkinan snap pick" di prediksi lawan

## Arsitektur

Rone Arena API hanya dipanggil oleh job terjadwal di backend; browser pengguna membaca snapshot statis dan menghitung skor sendiri, sehingga draft tetap jalan walau API sedang `limited`.

&#91;embedded content: arsitektur data · 4 komponen\]

Stack yang disarankan: frontend Next.js (atau React + Vite) yang di-deploy statis; job harian di cron serverless (contoh: GitHub Actions atau Cloudflare Workers Cron) yang menulis JSON ke storage/CDN. Snapshot berisi tabel meta, lane, matriks counter, dan matriks sinergi untuk sekitar 130 hero per tier, cukup kecil untuk diunduh sekali (< 1 MB terkompresi, perlu diukur).

## Kebutuhan non-fungsional

- **Kecepatan:** prediksi dan rekomendasi tampil < 200 ms setelah input; halaman pertama terbuka < 2 detik di jaringan 4G.
- **Mobile-first:** semua aksi draft bisa dilakukan satu tangan di layar 360 px.
- **Ketahanan:** jika snapshot hari ini gagal dibuat, website memakai snapshot terakhir dan menampilkan tanggalnya.
- **Bahasa:** antarmuka Bahasa Indonesia, nama hero mengikuti nama resmi (Inggris).
- **Privasi:** MVP tanpa akun; riwayat draft hanya di penyimpanan lokal browser.

## Metrik sukses

| Metrik | Definisi | Target awal |
| --- | --- | --- |
| Top-5 hit rate prediksi | % pick lawan yang ada di top 5 prediksi pada giliran itu | ≥ 50% (acak ≈ 4%) |
| Top-1 hit rate prediksi | % pick lawan yang sama dengan prediksi #1 | ≥ 15% |
| Rekomendasi dipakai | % giliran kita di mana hero yang dipick ada di top 5 rekomendasi | ≥ 40% |
| Draft selesai | % sesi yang mengisi 10 pick sampai akhir | ≥ 60% |
| 🆕 Priority pick diambil | % banner Priority Pick yang diikuti pengguna (pengguna memick hero banner pada giliran itu) | ≥ 50% |
| 🆕 Snap pick tertebak | % hero meta lepas yang benar dipick lawan di giliran lawan berikutnya | Belum ada target; ukur baseline dari log draft dulu |

Hit rate dihitung dari draft yang dimasukkan pengguna (anonim, opt-in). Data ini juga dipakai untuk mengkalibrasi bobot w dan a (termasuk w5 dan a6); versi pertama memakai bobot manual.

## Roadmap

1. **Fase 0, validasi data (1 minggu):** cek semua endpoint di atas, verifikasi urutan draft ranked di game, susun skema snapshot.
2. **Fase 1, MVP (3 sampai 4 minggu):** F-1 sampai F-11, template ranked dan MPL, bobot manual.
3. **Fase 2, personalisasi:** login VC untuk hero pool pengguna (`/api/user/heroes/frequent`), log draft opt-in, kalibrasi bobot otomatis.
4. **Fase 3, model terlatih:** jika log draft cukup (target ribuan draft), latih model yang memprediksi pick dari urutan draft; bandingkan dengan model heuristik.

## Risiko dan pertanyaan terbuka

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| API komunitas berhenti atau berubah format | Data basi atau kosong | Snapshot + validasi skema di job; atribusi dan kontak dengan maintainer |
| Statistik agregat tidak menangkap gaya draft tim tertentu | Akurasi top-1 rendah | Tampilkan top 5 + alasan, bukan satu jawaban; kumpulkan log draft |
| Input manual terlalu lambat saat draft | Pengguna meninggalkan fitur | Pencarian fuzzy, ikon besar, hero sering dipakai di atas |
| Patch baru mengubah meta | Rekomendasi salah beberapa hari pertama | Default 3 hari setelah patch, label versi patch |
| 🆕 Banner memaksa hero meta yang tidak cocok dengan gaya main pengguna | Pengguna mengabaikan banner atau kehilangan kepercayaan | Banner bisa ditutup; hanya tampil bila cocok dengan lane; pengecualian counter < −3%; ukur "Priority pick diambil" |
| 🆕 Ambang meta (40% / top 10 ban) tidak seimbang antar tier | Daftar meta terlalu pendek atau terlalu longgar di tier tertentu | Ambang disimpan sebagai konfigurasi; kalibrasi dari log draft |

- [ ] Berapa jumlah ban dan urutan pick ranked yang tepat per tier di patch saat ini?
- [ ] Apakah `increase_win_rate` di `counters` dan `compatibility` dihitung per lane atau per match? Ini memengaruhi cara normalisasi.
- [ ] Apakah perlu izin atau kuota khusus dari maintainer Rone Arena untuk job harian sekitar 300+ request?
- [ ] Domain dan nama produk final.
- [ ] 🆕 Apakah ambang Contest Rate 40% dan top 10 ban rate tepat untuk tiap tier? Kalibrasi dari log draft. Catatan dari snapshot 4 Nov 2026 (patch 2.1.18, 7 hari): pick rate di API kecil (maksimum 2,4% sampai 4,5% per tier), jadi Contest Rate praktis ditentukan ban rate. Hero dengan Contest Rate ≥ 40% hanya 1 di Epic, 4 di Legend, 6 di Mythic, 10 di Honor, dan 9 di Glory. Syarat "top 10 ban rate" di Epic berarti ban rate serendah 12,7%, jauh dari kesan "hero OP".
- [ ] 🆕 Hero meta dengan win rate ≤ 50% menghasilkan Priority Score ≤ 0 (contoh: Hirara, ban 69,5% tetapi win rate 50,0%). Apakah itu perilaku yang diinginkan, atau hero yang sering diban perlu tetap dihitung sebagai ancaman di saran ban?

## Sumber

- [Rone Arena API, repositori GitHub](https://github.com/ridwaanhall/rone-arena-api): router `heroes.py`, `academy.py`, `esports.py`, `user.py`, dan skema esports dibaca langsung.
- [Rone Arena API docs](https://arena.rone.dev/api/docs)
