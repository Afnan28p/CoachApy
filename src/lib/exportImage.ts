// Ekspor papan ke PNG: SVG disalin, gambar hero disisipkan sebagai data URL agar kanvas tidak "tainted".

import { MAP_H, MAP_W } from './board';

// sama dengan resolusi foto peta
const OUT_W = 3072;
const OUT_H = 2049;
/** CDN gambar hero kadang lambat; ekspor tidak boleh terasa macet karenanya. */
const IMAGE_TIMEOUT_MS = 6000;

async function toDataUrl(href: string): Promise<string> {
  const blob = await (await fetch(href, { mode: 'cors', signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) })).blob();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Selalu seluruh peta, apa pun posisi zoom di layar. Hero yang gambarnya gagal dimuat tetap tampil dengan namanya. */
export async function boardToPng(svg: SVGSVGElement): Promise<Blob> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `0 0 ${MAP_W} ${MAP_H}`);
  clone.setAttribute('width', String(OUT_W));
  clone.setAttribute('height', String(OUT_H));
  // foto peta berada di lapisan terpisah di layar; untuk ekspor dimasukkan sebagai dasar SVG
  const photo = svg.parentElement?.querySelector<HTMLImageElement>('.board-map');
  if (photo) {
    const base = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    base.setAttribute('href', photo.currentSrc || photo.src);
    base.setAttribute('width', String(MAP_W));
    base.setAttribute('height', String(MAP_H));
    base.setAttribute('preserveAspectRatio', 'none');
    clone.insertBefore(base, clone.firstChild);
  }
  await Promise.all(
    [...clone.querySelectorAll('image')].map(async (img) => {
      try {
        img.setAttribute('href', await toDataUrl(img.getAttribute('href') ?? ''));
      } catch {
        img.remove();
      }
    }),
  );
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('Papan gagal digambar.'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    canvas.getContext('2d')!.drawImage(image, 0, 0, OUT_W, OUT_H);
    return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Ekspor gagal.'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeFileName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'coach-apy';
