import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { loadHeroes, loadManifest, loadProStats } from '../lib/data';

const BASE = import.meta.env.BASE_URL ?? './';

const FEATURES = [
  {
    img: 'draft-board.webp',
    alt: 'Draft Board Coach Apy saat draft MPL berjalan, dengan ban, pick, dan panel rekomendasi',
    title: 'Draft Assistant',
    to: '/draft',
    cta: 'Buka Draft Assistant',
    text: 'Masukkan ban dan pick sesuai urutan MPL atau ranked. Setiap giliran menampilkan 5 hero yang paling mungkin dipick lawan dan 5 rekomendasi untukmu, lengkap dengan alasannya. Banner Priority Pick muncul saat hero meta lolos ban.',
  },
  {
    img: 'papan.webp',
    alt: 'Papan simulasi dengan token hero dua tim, panah rotasi, dan daftar frame',
    title: 'Papan simulasi',
    to: '/papan',
    cta: 'Buka papan simulasi',
    text: 'Taruh token 5 lawan 5 di peta, gambar rotasi dan zona teamfight, lalu susun frame dan putar seperti slide. Pemain membukanya lewat link hanya-lihat.',
  },
  {
    img: 'scouting.webp',
    alt: 'Profil tim MPL dengan rekor, win rate per sisi, hero favorit, dan ban',
    title: 'Scouting lawan',
    to: '/scouting',
    cta: 'Buka scouting',
    text: 'Lihat rekor tim MPL, win rate di sisi Biru dan Merah, hero favorit, ban yang sering dipakai, dan hero yang selalu diban lawan. Satu tombol mengubah profil itu menjadi draft plan.',
  },
  {
    img: 'playbook.webp',
    alt: 'Strategi playbook dengan hero inti, penjelasan, dan materi terkait',
    title: 'Playbook',
    to: '/tim',
    cta: 'Buka workspace tim',
    text: 'Kumpulkan komposisi, rencana early game, dan rotasi tim. Tiap strategi menautkan papan simulasi dan draft plan, dan bisa dibagikan ke pemain.',
  },
];

const FLOW = [
  { title: 'Scouting lawan', text: 'Profil tim lawan dari data pick dan ban MPL.', on: true },
  { title: 'Susun draft', text: 'Simpan target ban, first pick, dan counter cadangan per lawan, lalu uji di Draft Assistant.', on: true },
  { title: 'Latih di papan', text: 'Rotasi dan teamfight langkah demi langkah di papan simulasi.', on: true },
  { title: 'Review scrim', text: 'Catatan per pemain dan link VOD dengan penanda waktu.', on: true },
];

const ROLES = [
  { title: 'Head coach', text: 'Menyusun draft plan per lawan, menguji urutan ban dan pick, dan memimpin sesi di papan simulasi.' },
  { title: 'Analyst', text: 'Membaca profil tim lawan, serta pick rate, ban rate, dan win rate per region dan musim.' },
  { title: 'Pemain', text: 'Membuka rencana dan papan dari link hanya-lihat, dan memakai rekomendasi per lane saat draft.' },
];

const FAQ = [
  {
    q: 'Dari mana datanya?',
    a: 'Statistik ranked dari Rone Arena API, dengan MLBBHub sebagai cadangan. Data pertandingan MPL dari Liquipedia, dilisensikan CC BY-SA 3.0. Data diperbarui lewat job terjadwal, dan tanggalnya tampil di halaman draft.',
  },
  { q: 'Apakah gratis?', a: 'Saat ini gratis dan tanpa akun. Workspace, papan, dan riwayat draft tersimpan di browser perangkatmu; unduh cadangan tim untuk memindahkannya.' },
  {
    q: 'Seberapa akurat prediksinya?',
    a: 'Prediksi memakai skor dari statistik agregat, bukan riwayat draft tiap tim, jadi hasilnya berupa 5 kandidat beserta alasan, bukan satu jawaban pasti.',
  },
  { q: 'Bisa dipasang di HP?', a: 'Bisa. Buka Coach Apy di Chrome Android lalu pilih Tambahkan ke layar utama, atau di Safari iPhone lewat Bagikan lalu Tambah ke Layar Utama. Halaman yang pernah dibuka tetap bisa dipakai tanpa internet.' },
  { q: 'Apakah ini produk resmi Moonton?', a: 'Bukan. Coach Apy adalah proyek tidak resmi dan tidak berafiliasi dengan atau didukung oleh Moonton. Gambar peta dan potret hero adalah milik Moonton.' },
];

const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('id-ID', { dateStyle: 'medium' }) : '—');

function useLiveNumbers() {
  const [n, setN] = useState<{ heroes?: number; games?: number; updated?: string }>({});
  useEffect(() => {
    let alive = true;
    loadHeroes().then((r) => alive && setN((s) => ({ ...s, heroes: r.data.heroes.length }))).catch(() => {});
    loadManifest().then((r) => alive && setN((s) => ({ ...s, updated: r.data.generatedAt }))).catch(() => {});
    loadProStats()
      .then((r) => alive && setN((s) => ({ ...s, games: r.data.entries.reduce((t, e) => t + e.games, 0) })))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return n;
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

function Shot({ img, alt, eager }: { img: string; alt: string; eager?: boolean }) {
  return (
    <span className="shot">
      <img src={`${BASE}screens/${img}`} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" />
    </span>
  );
}

/** Angka naik saat pertama terlihat. Tanpa library; langsung tampil final bila pengguna memilih gerak dikurangi. */
function CountUp({ value }: { value?: number }) {
  const [shown, setShown] = useState(0);
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    if (value === undefined) return;
    if (calm()) return setShown(value);
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t: number) => {
        const k = Math.min(1, (t - t0) / 800);
        setShown(Math.round(value * (1 - (1 - k) ** 3)));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    if (el.current) io.observe(el.current);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value]);
  return <b ref={el}>{value === undefined ? '—' : shown.toLocaleString('id-ID')}</b>;
}

/** Pratinjau produk: tab mengganti tangkapan layar, dan gambar mengikuti kursor sedikit. */
function Showcase() {
  const [tab, setTab] = useState(0);
  const [pinned, setPinned] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  // ganti sendiri sampai pengguna memilih tab
  useEffect(() => {
    if (pinned || calm()) return;
    const t = setInterval(() => setTab((i) => (i + 1) % FEATURES.length), 4500);
    return () => clearInterval(t);
  }, [pinned]);

  const tilt = (e: RPointerEvent<HTMLDivElement>) => {
    if (!finePointer() || calm() || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    stage.current.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 7}deg`);
    stage.current.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -7}deg`);
  };
  const reset = () => {
    stage.current?.style.setProperty('--rx', '0deg');
    stage.current?.style.setProperty('--ry', '0deg');
  };

  return (
    <div className="showcase">
      <div className="showcase__tabs" role="tablist" aria-label="Pratinjau fitur">
        {FEATURES.map((f, i) => (
          <button
            key={f.title}
            type="button"
            role="tab"
            aria-selected={i === tab}
            className={i === tab ? 'is-on' : ''}
            onClick={() => {
              setTab(i);
              setPinned(true);
            }}
          >
            {f.title}
            {i === tab && !pinned && <i key={tab} aria-hidden />}
          </button>
        ))}
      </div>
      <div className="showcase__stage" ref={stage} onPointerMove={tilt} onPointerLeave={reset}>
        {FEATURES.map((f, i) => (
          <img
            key={f.img}
            src={`${BASE}screens/${f.img}`}
            alt={i === tab ? f.alt : ''}
            className={i === tab ? 'is-on' : ''}
            loading={i === 0 ? 'eager' : 'lazy'}
            decoding="async"
          />
        ))}
      </div>
    </div>
  );
}

export default function Landing() {
  const n = useLiveNumbers();
  const root = useRef<HTMLElement>(null);

  // animasi muncul dipasang oleh JS: tanpa JS atau saat dicetak, isi tetap terlihat
  useEffect(() => {
    if (calm() || !root.current) return;
    const els = [...root.current.querySelectorAll('[data-reveal]')];
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }),
      { rootMargin: '0px 0px -8% 0px' },
    );
    els.forEach((el) => {
      el.classList.add('reveal');
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  /** Sorotan grid dan kartu mengikuti kursor: hanya menulis dua variabel CSS. */
  const spot = (e: RPointerEvent<HTMLElement>) => {
    if (!finePointer()) return;
    const el = (e.target as Element).closest<HTMLElement>('[data-spot]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  return (
    <main ref={root} onPointerMove={spot}>
      <div className="hero-band" data-spot>
      <section className="wrap hero-sec">
        <div>
          <p className="kicker">Ruang kerja coach Mobile Legends</p>
          <h1>Coach Apy</h1>
          <p className="hero-sec__lead">
            Baca draft lawan sebelum giliranmu: prediksi pick, rekomendasi hero, dan peringatan saat hero meta lolos ban,
            dari statistik ranked dan pertandingan MPL.
          </p>
          <div className="hero-sec__cta">
            <Link to="/draft" className="btn btn--primary">
              Coba Draft Assistant
            </Link>
            <Link to="/tim" className="btn">
              Buat workspace tim
            </Link>
          </div>
        </div>
        <Showcase />
      </section>
      </div>

      <section className="strip" aria-label="Data terkini">
        <div>
          <CountUp value={n.heroes} />
          <span>hero dianalisis</span>
        </div>
        <div>
          <CountUp value={n.games} />
          <span>game MPL tercatat (ID, PH, MY)</span>
        </div>
        <div>
          <b>{fmtDate(n.updated)}</b>
          <span>update data ranked terakhir</span>
        </div>
      </section>

      <section className="wrap sec" aria-label="Fitur utama">
        {FEATURES.map((f) => (
          <article className="feat" key={f.title} data-reveal>
            <div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
              <Link to={f.to} className="btn feat__cta">
                {f.cta}
              </Link>
            </div>
            <Shot img={f.img} alt={f.alt} />
          </article>
        ))}
      </section>

      <section className="wrap sec">
        <h2>Alur kerja coach</h2>
        <ol className="flow" data-reveal>
          {FLOW.map((s, i) => (
            <li key={s.title} data-spot>
              <b>{i + 1}</b>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <span className={`status ${s.on ? 'status--on' : 'status--soon'}`}>{s.on ? 'Tersedia' : 'Sedang dibangun'}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap sec">
        <h2>Untuk siapa</h2>
        <div className="roles-grid" data-reveal>
          {ROLES.map((r) => (
            <div className="role-card" key={r.title} data-spot>
              <h3>{r.title}</h3>
              <p>{r.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap sec" id="sumber-data">
        <h2>FAQ dan sumber data</h2>
        <div className="faq">
          {FAQ.map((f, i) => (
            <details key={f.q} open={i === 0}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
