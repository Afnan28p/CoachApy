import { memo } from 'react';
import { MAP_H, MAP_W } from '../../lib/board';
import { MapVector } from './MapVector';

/** Foto peta utuh dari pengguna, dipertajam dengan model super-resolution. */
export const MAP_URL = `${import.meta.env.BASE_URL}map/land-of-dawn-v2.webp`;

interface View {
  x: number;
  y: number;
  w: number;
}

/**
 * Foto berada di lapisan sendiri di bawah SVG. Di dalam SVG, foto beresolusi tinggi ikut digambar ulang
 * setiap token bergerak, dan itu menurunkan kelancaran menjadi 30 fps.
 */
export function MapLayer({ view, onError }: { view: View; onError: () => void }) {
  const transform = `scale(${MAP_W / view.w}) translate(${(-view.x / MAP_W) * 100}%, ${(-view.y / MAP_H) * 100}%)`;
  return <img className="board-map" src={MAP_URL} alt="" draggable={false} style={{ transform }} onError={onError} />;
}

/** Dipakai bila foto gagal dimuat. Digambar di kanvas persegi, jadi direntangkan ke ukuran foto. */
export const MapFallback = memo(function MapFallback() {
  return (
    <g transform={`scale(${MAP_W / 1000} ${MAP_H / 1000})`}>
      <MapVector />
    </g>
  );
});
