// "AI lawan" untuk latihan draft: memakai model prediksi yang sama dengan Draft Assistant, dari sudut pandang lawan.
import type { Scored, Side } from '../types';
import { other } from '../types';
import type { DraftView } from './draft';
import type { Model } from './engine';
import { predictPicks, recommendPicks, suggestBans } from './engine';
import { nextPickIndex, remainingPicks } from './draft';

export type AiLevel = 'easy' | 'hard';

function weighted(items: Scored[], rng: () => number): number {
  const total = items.reduce((s, x) => s + x.value, 0);
  let r = rng() * total;
  for (const x of items) {
    r -= x.value;
    if (r <= 0) return x.heroId;
  }
  return items[items.length - 1].heroId;
}

/** Hero pilihan AI untuk giliran sekarang. Sulit = pilihan terbaik; mudah = diacak mengikuti peluangnya. */
export function aiChoose(model: Model, view: DraftView, aiSide: Side, level: AiLevel, rng: () => number = Math.random): number {
  const own = view.picks[aiSide];
  const rival = view.picks[other(aiSide)];
  if (view.step?.type === 'ban') {
    const list = suggestBans({ model, ourPicks: own, enemyPicks: rival, unavailable: view.used });
    return level === 'hard' ? list[0].heroId : list[Math.floor(rng() * Math.min(5, list.length))].heroId;
  }
  const list = predictPicks({ model, enemyPicks: own, ourPicks: rival, unavailable: view.used, enemyPickNo: own.length + 1 });
  return level === 'hard' ? list[0].heroId : weighted(list, rng);
}

/** Top 5 rekomendasi untuk pemain pada giliran pick-nya, dipakai sebagai petunjuk dan penilaian. */
export function trainerAdvice(model: Model, view: DraftView, side: Side): Scored[] {
  const enemy = other(side);
  const ourPicks = view.picks[side];
  const enemyPicks = view.picks[enemy];
  const predicted = enemyPicks.length < 5 ? predictPicks({ model, enemyPicks, ourPicks, unavailable: view.used, enemyPickNo: enemyPicks.length + 1 }) : [];
  const next = nextPickIndex(view.steps, view.cursor, side);
  return recommendPicks({
    model,
    ourPicks,
    enemyPicks,
    unavailable: view.used,
    ourPickNo: ourPicks.length + 1,
    enemyRemaining: next >= 0 ? remainingPicks(view.steps, next + 1, enemy) : 0,
    lane: 'all',
    predicted,
  }).items.slice(0, 5);
}
