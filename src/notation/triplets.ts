import type { Note } from '../model/types';
import { barLength, barOf, isTriplet, type Meter } from './time';

export interface TripletGroup {
  start: number;
  end: number;
  /** Länge einer Triolennote */
  unit: number;
}

/**
 * Triolengruppen, ausgerichtet am Taktanfang. Eine längere Triolennote, die in eine
 * schon vorhandene kürzere Gruppe passt (Viertel + Achtel unter einer 3), gehört dazu.
 */
export function tripletGroups(notes: readonly Note[], meter: Meter): TripletGroup[] {
  const len = barLength(meter);
  const groups: TripletGroup[] = [];
  for (const n of notes.filter((n) => isTriplet(n.l)).sort((a, b) => a.l - b.l || a.t - b.t)) {
    if (groups.some((g) => n.t >= g.start && n.t + n.l <= g.end)) continue;
    const bar = barOf(n.t, meter) * len;
    const start = bar + Math.floor((n.t - bar) / (3 * n.l)) * 3 * n.l;
    groups.push({ start, end: start + 3 * n.l, unit: n.l });
  }
  return groups.sort((a, b) => a.start - b.start);
}
