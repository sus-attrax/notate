import type { Barline, Score } from '../model/types';
import { barLength, pickupSkip, Q, type Meter } from './time';

/** Letzter Takt mit Noten oder Akkorden, mindestens 1. */
export function usedBars(score: Score, meter: Meter): number {
  const len = barLength(meter);
  let bars = 1;
  for (const n of score.notes) bars = Math.max(bars, Math.ceil((n.t + n.l) / len));
  for (const [bar, slots] of Object.entries(score.chords)) if (slots.some(Boolean)) bars = Math.max(bars, +bar + 1);
  return bars;
}

function shiftBars(score: Score, by: 1 | -1, meter: Meter): Score {
  const move = <T>(rec: Record<number, T>) =>
    Object.fromEntries(
      Object.entries(rec)
        .map(([bar, v]) => [+bar + by, v] as const)
        .filter(([bar]) => bar >= 0),
    ) as Record<number, T>;
  return {
    ...score,
    notes: score.notes.map((n) => ({ ...n, t: n.t + by * barLength(meter) })),
    chords: move(score.chords),
    marks: move(score.marks),
    barlines: move(score.barlines),
    barCount: Math.max(1, score.barCount + by),
  };
}

/**
 * Auftakt setzen (Ticks) oder mit 0 entfernen. Vorhandener Inhalt rückt beim Hinzufügen einen
 * Takt nach hinten, beim Entfernen zurück, falls der Auftakt leer ist.
 * null = im Auftakt stehen Noten oder Akkorde, die dabei verschwinden würden.
 */
export function setPickup(score: Score, pickup: number, meter: Meter): Score | null {
  const len = barLength(meter);
  const had = pickupSkip(score.pickup, meter) > 0;
  const next = pickup > 0 && pickup < len ? pickup : 0;
  const hasChord = Object.values(score.chords).some((s) => s.some(Boolean));
  const filled = score.notes.length > 0 || hasChord;

  if (next && !had) return { ...(filled ? shiftBars(score, 1, meter) : score), pickup: next };
  if (next) {
    const skip = pickupSkip(next, meter);
    const hidden = score.notes.some((n) => n.t < skip) || score.chords[0]?.some((c, i) => c && (i + 1) * Q <= skip);
    return hidden ? null : { ...score, pickup: next };
  }
  const pickupEmpty = !score.notes.some((n) => n.t < len) && !score.chords[0]?.some(Boolean);
  return { ...(had && filled && pickupEmpty ? shiftBars(score, -1, meter) : score), pickup: 0 };
}

/** Sichtbare Takte: am Ende steht immer ein leerer Takt zum Weiterschreiben. */
export function visibleBars(score: Score, meter: Meter): number {
  const len = barLength(meter);
  const end = score.notes.reduce((max, n) => Math.max(max, n.t + n.l), 0);
  return Math.max(4, score.barCount, Math.ceil(end / len) + 1);
}

/** Andere Taktart: Die Noten bleiben, wo sie sind, nur die Taktstriche rücken. */
export function changeMeter(score: Score, from: Meter, to: Meter): Score {
  const oldSkip = pickupSkip(score.pickup, from);
  if (!oldSkip) return score;
  const pickup = score.pickup < barLength(to) ? score.pickup : 0;
  const move = pickupSkip(pickup, to) - oldSkip; // der Auftakt bleibt vor dem ersten vollen Takt
  return { ...score, pickup, notes: score.notes.map((n) => ({ ...n, t: n.t + move })) };
}

export function setBarline(score: Score, index: number, line: Barline | ''): Score {
  const { [index]: _, ...rest } = score.barlines;
  return { ...score, barlines: line ? { ...rest, [index]: line } : rest };
}
