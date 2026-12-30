import { HIGHEST, LOWEST } from '../model/types';
import { barLength, baseValue, dotted, EIGHTH, isTriplet, NOTE_VALUES, pickupSkip, type Meter } from './time';

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const clampPitch = (d: number) => clamp(d, LOWEST, HIGHEST);

const LENGTHS = NOTE_VALUES.flatMap((v) => [dotted(v), v]);

/** Längster Notenwert, der in den verfügbaren Platz passt (Ganze im 3/4 → punktierte Halbe). */
const fitLength = (l: number, space: number) => (l <= space ? l : (LENGTHS.find((v) => v <= space) ?? l));

/**
 * Raster „Auto“: Werte ab Achtel rasten auf Achtel ein, kürzere auf ihre Länge, Triolen auf
 * ihre Länge. Die Note bleibt immer ganz in ihrem Takt.
 * null = hier ist kein Platz (Triolengruppe länger als der Takt).
 */
export function snap(t: number, l: number, meter: Meter, pickup = 0): { t: number; l: number } | null {
  const len = barLength(meter);
  const skip = pickupSkip(pickup, meter);
  const pos = Math.max(skip, t);
  const bar = Math.floor(pos / len) * len;
  const first = bar === 0 ? skip : 0; // relativ zum Taktanfang

  if (isTriplet(l)) {
    const span = 3 * l;
    const lastGroup = Math.floor(len / span) - 1;
    const firstGroup = Math.ceil(first / span);
    if (lastGroup < firstGroup) return null;
    return { t: bar + clamp(Math.round((pos - bar) / l) * l, firstGroup * span, (lastGroup + 1) * span - l), l };
  }

  const length = fitLength(l, len - first);
  const step = Math.min(baseValue(length), EIGHTH);
  const last = Math.floor((len - length) / step) * step;
  return { t: bar + clamp(Math.round((pos - bar) / step) * step, first, last), l: length };
}
