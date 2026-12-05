import { memo } from 'react';

// Peta cadangan: vektor buatan sendiri, dipakai bila gambar peta gagal dimuat.
// Posisi ditelusuri dari tangkapan layar yang perspektifnya diluruskan ke kanvas 1000 x 1000.
// Peta titik-simetris: hanya sisi Biru yang ditulis, sisi Merah adalah putaran 180 derajat.
const C = {
  ground: '#0C1A24',
  grass: '#12262B',
  lane: '#22304A',
  plaza: '#263654',
  river: '#123C57',
  riverEdge: '#1A5273',
  rock: '#2B3B55',
  rockTop: '#37496A',
  wall: '#46597E',
  blue: '#2F80FF',
  red: '#FF4D5E',
  buffBlue: '#8B7CFF',
  buffRed: '#FF8A3D',
  cyan: '#22D3EE',
};

/** Gugus batu hutan: [x, y, lebar, tinggi]. */
const ROCKS: [number, number, number, number][] = [
  [100, 275, 100, 90],
  [175, 145, 130, 90],
  [345, 125, 95, 58],
  [340, 190, 85, 72],
  [90, 450, 76, 135],
  [120, 610, 88, 95],
  [240, 640, 88, 76],
  [330, 550, 76, 88],
  [440, 650, 108, 66],
  [345, 745, 90, 66],
  [370, 825, 58, 50],
  [460, 875, 128, 42],
];

/** Batu memanjang di tepi sungai: [x, y, panjang, sudut]. */
const RIDGES: [number, number, number, number][] = [
  [215, 385, 112, 35],
  [370, 468, 92, 40],
  [440, 395, 84, 40],
];

/** Turret sisi Biru: lane bawah, lane kiri, lane tengah; dari base ke luar. */
const TURRETS: [number, number][] = [
  [280, 935],
  [480, 935],
  [780, 935],
  [65, 720],
  [65, 520],
  [65, 220],
  [210, 790],
  [345, 655],
  [430, 570],
];

/** Buff sisi Biru: [x, y, warna]. */
const BUFFS: [number, number, string][] = [
  [225, 505, C.buffBlue],
  [480, 775, C.buffRed],
];

function Rock({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const c = Math.min(w, h) * 0.3;
  const [l, r, t, b] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
  const pts = `${l + c},${t} ${r - c},${t} ${r},${t + c} ${r},${b - c} ${r - c},${b} ${l + c},${b} ${l},${b - c} ${l},${t + c}`;
  return (
    <g>
      <polygon points={pts} fill={C.rock} />
      <polygon points={pts} fill={C.rockTop} transform={`translate(${x} ${y - 4}) scale(0.62) translate(${-x} ${-y})`} />
    </g>
  );
}

/** Satu sisi peta. */
function Half({ color }: { color: string }) {
  return (
    <g>
      {/* plaza base dan dindingnya */}
      <polygon points="0,690 100,690 320,900 320,1000 0,1000" fill={C.plaza} />
      <g stroke={C.wall} strokeWidth={13} strokeLinecap="round">
        <line x1={85} y1={682} x2={188} y2={740} />
        <line x1={248} y1={790} x2={318} y2={892} />
      </g>
      <polygon points="110,835 148,878 110,921 72,878" fill={color} />
      <polygon points="110,855 130,878 110,901 90,878" fill="#E6EDF7" opacity={0.75} />
      {ROCKS.map(([x, y, w, h]) => (
        <Rock key={`${x}-${y}`} x={x} y={y} w={w} h={h} />
      ))}
      {RIDGES.map(([x, y, len, deg]) => (
        <line key={`${x}-${y}`} x1={x - len / 2} y1={y} x2={x + len / 2} y2={y} transform={`rotate(${deg} ${x} ${y})`} stroke={C.rock} strokeWidth={26} strokeLinecap="round" />
      ))}
      {BUFFS.map(([x, y, c]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r={40} fill={c} opacity={0.14} />
          <circle cx={x} cy={y} r={20} fill="none" stroke={c} strokeWidth={4} />
          <circle cx={x} cy={y} r={8} fill={c} />
        </g>
      ))}
      {TURRETS.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x - 11} y={y - 11} width={22} height={22} transform={`rotate(45 ${x} ${y})`} fill={color} stroke="#0C1A24" strokeWidth={3} />
      ))}
    </g>
  );
}

function Pit({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={56} fill={C.ground} stroke={C.rockTop} strokeWidth={13} strokeDasharray="72 16" />
      <text x={x} y={y + 7} textAnchor="middle" fontSize={22} fontWeight={600} fill={C.cyan} fontFamily="Chakra Petch, sans-serif">
        {label}
      </text>
    </g>
  );
}

function River({ fill, grow }: { fill: string; grow: number }) {
  return (
    <g fill={fill}>
      <ellipse cx={270} cy={300} rx={128 + grow} ry={100 + grow} transform="rotate(38 270 300)" />
      <ellipse cx={730} cy={700} rx={128 + grow} ry={100 + grow} transform="rotate(38 730 700)" />
      <path d="M340 365 C 420 425, 440 475, 500 500 S 580 575, 660 635" fill="none" stroke={fill} strokeWidth={84 + grow * 2} strokeLinecap="round" />
    </g>
  );
}

export const MapVector = memo(function MapVector() {
  return (
    <g aria-hidden pointerEvents="none">
      <rect width={1000} height={1000} fill={C.ground} />
      <rect x={80} y={80} width={840} height={840} fill={C.grass} />

      {/* lane tepi dan lane tengah */}
      <g fill="none" stroke={C.lane} strokeLinejoin="round" strokeLinecap="round">
        <rect x={52} y={52} width={896} height={896} rx={20} strokeWidth={70} />
        <path d="M230 770 L770 230" strokeWidth={54} />
      </g>

      {/* sungai berkelok dengan dua kolam */}
      {/* tepi digambar lebih dulu untuk seluruh bentuk, jadi kolam dan alur menyatu tanpa garis di dalamnya */}
      <River fill={C.riverEdge} grow={4} />
      <River fill={C.river} grow={0} />
      {/* lane tengah melintasi sungai di atas jembatan */}
      <path d="M455 545 L545 455" stroke={C.lane} strokeWidth={54} />

      <Half color={C.blue} />
      <g transform="rotate(180 500 500)">
        <Half color={C.red} />
      </g>

      {/* dua penyeberangan rumput */}
      <g stroke={C.grass} strokeWidth={44} strokeLinecap="round">
        <line x1={350} y1={445} x2={415} y2={385} />
        <line x1={585} y1={615} x2={650} y2={555} />
      </g>

      <Pit x={262} y={280} label="Lord" />
      <Pit x={738} y={720} label="Turtle" />
    </g>
  );
});
