// Link hanya-lihat tanpa server: isi papan/rencana dikompres lalu dimuat di dalam URL.
import type { Board } from './board';
import { isValidBoard, migrateBoard } from './board';
import type { DraftPlan, PlayEntry } from './workspace';
import { isValidPlan, isValidPlay } from './workspace';

export type SharePayload =
  | { kind: 'board'; board: Board }
  | { kind: 'plan'; plan: DraftPlan; team: string }
  | { kind: 'play'; play: PlayEntry; team: string };

/** Batas aman panjang link agar masih bisa ditempel di aplikasi chat. */
export const MAX_SHARE_CHARS = 60000;

const toB64Url = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64Url = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: GenericTransformStream) {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeShare(p: SharePayload): Promise<string> {
  return toB64Url(await pipe(new TextEncoder().encode(JSON.stringify(p)), new CompressionStream('gzip')));
}

/** Isi link datang dari luar: selalu divalidasi. Mengembalikan null bila rusak. */
export async function decodeShare(code: string): Promise<SharePayload | null> {
  try {
    const p = JSON.parse(new TextDecoder().decode(await pipe(fromB64Url(code), new DecompressionStream('gzip')))) as SharePayload;
    if (p.kind === 'board') {
      const board = migrateBoard(p.board);
      return isValidBoard(board) ? { kind: 'board', board } : null;
    }
    if (p.kind === 'plan' && isValidPlan(p.plan) && typeof p.team === 'string') return p;
    if (p.kind === 'play' && isValidPlay(p.play) && typeof p.team === 'string') return p;
    return null;
  } catch {
    return null;
  }
}

export const shareUrl = (code: string) => `${location.origin}${location.pathname}#/lihat/${code}`;

/** Membuka tampilan hanya-lihat yang langsung memanggil dialog cetak (Simpan sebagai PDF). */
export async function openPrintView(p: SharePayload) {
  const tab = window.open('', '_blank'); // harus sinkron dengan klik, kalau tidak diblokir browser
  const url = `${shareUrl(await encodeShare(p))}?cetak=1`;
  if (tab) tab.location.href = url;
  else location.href = url;
}
