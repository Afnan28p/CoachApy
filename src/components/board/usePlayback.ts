import { useCallback, useEffect, useRef, useState } from 'react';
import type { Board, Point } from '../../lib/board';
import { interpolate } from '../../lib/board';

const MOVE_MS = 800;
const HOLD_MS = 900;

/** Memutar frame seperti slide; token bergerak halus dari frame sebelumnya. */
export function usePlayback(board: Board, index: number, setIndex: (i: number) => void) {
  const [playing, setPlaying] = useState(false);
  const [positions, setPositions] = useState<Record<string, Point> | null>(null);
  const raf = useRef(0);
  const live = useRef({ board, setIndex });
  live.current = { board, setIndex };

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    setPlaying(false);
    setPositions(null);
  }, []);

  const play = useCallback(() => {
    const frames = live.current.board.frames;
    if (frames.length < 2) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const move = reduced ? 0 : MOVE_MS;
    let from = index >= frames.length - 1 ? 0 : index;
    live.current.setIndex(from);
    let start = performance.now();
    let arrived = false;
    setPlaying(true);
    const tick = (now: number) => {
      const fs = live.current.board.frames;
      const t = now - start;
      if (t < move) {
        setPositions(interpolate(fs[from], fs[from + 1], t / move));
      } else {
        if (!arrived) {
          arrived = true;
          live.current.setIndex(from + 1);
          setPositions(null);
        }
        if (t >= move + HOLD_MS) {
          from += 1;
          if (from >= fs.length - 1) return stop();
          start = now;
          arrived = false;
        }
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [index, stop]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return { playing, positions, play, stop };
}
