import type { DraftStep, DraftTemplate, Side } from '../types';
import { other } from '../types';
import data from '../data/templates.json';

export const TEMPLATES = data.templates as DraftTemplate[];

export interface DraftState {
  templateId: string;
  /** hero yang dimasukkan, berurutan sesuai template.steps */
  actions: number[];
}

export interface DraftView {
  steps: DraftStep[];
  cursor: number;
  done: boolean;
  step: DraftStep | null;
  bans: Record<Side, number[]>;
  picks: Record<Side, number[]>;
  used: Set<number>;
  /** nomor pick (1..5) untuk langkah saat ini bagi sisi yang sedang giliran */
  pickNo: number | null;
}

export function getTemplate(id: string): DraftTemplate {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
}

export function deriveDraft(templateId: string, actions: number[]): DraftView {
  const steps = getTemplate(templateId).steps;
  const bans: Record<Side, number[]> = { blue: [], red: [] };
  const picks: Record<Side, number[]> = { blue: [], red: [] };
  const used = new Set<number>();
  actions.forEach((hero, i) => {
    const s = steps[i];
    if (!s) return;
    (s.type === 'ban' ? bans : picks)[s.side].push(hero);
    used.add(hero);
  });
  const cursor = Math.min(actions.length, steps.length);
  const step = steps[cursor] ?? null;
  return {
    steps,
    cursor,
    done: cursor >= steps.length,
    step,
    bans,
    picks,
    used,
    pickNo: step && step.type === 'pick' ? picks[step.side].length + 1 : null,
  };
}

/** Jumlah pick yang tersisa untuk sebuah sisi, mulai dari langkah `from` (inklusif). */
export function remainingPicks(steps: DraftStep[], from: number, side: Side): number {
  return steps.slice(from).filter((s) => s.type === 'pick' && s.side === side).length;
}

/** Langkah pick berikutnya (index >= from) milik sisi tertentu, atau -1. */
export function nextPickIndex(steps: DraftStep[], from: number, side: Side): number {
  for (let i = from; i < steps.length; i++) if (steps[i].type === 'pick' && steps[i].side === side) return i;
  return -1;
}

export function stepLabel(view: DraftView, index: number): string {
  const s = view.steps[index];
  if (!s) return '';
  const same = view.steps.slice(0, index + 1).filter((x) => x.type === s.type && x.side === s.side).length;
  return `${s.side === 'blue' ? 'Biru' : 'Merah'} – ${s.type === 'ban' ? 'Ban' : 'Pick'} ${same}`;
}

export { other };
