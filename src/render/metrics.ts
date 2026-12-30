import type { Note } from '../model/types';
import { HIGHEST, LOWEST } from '../model/types';
import type { Rest } from '../notation/rests';
import { barLength, isDotted, pickupSkip, type Meter } from '../notation/time';

/** Linienabstand in Pixeln; eine diatonische Stufe ist die Hälfte. */
export const SPACE = 22;
export const STEP = SPACE / 2;
/** Leiste mit den Taktnummern */
export const STRIP = 24;
/** Mitte der höchsten Stufe. Darüber liegt der Platz für Akkordsymbole. */
const TOP = STRIP + 38;
export const HEIGHT = TOP + (HIGHEST - LOWEST) * STEP + 16;

export const TOP_LINE = 38;
export const MIDDLE_LINE = 34;
export const BOTTOM_LINE = 30;

export const yOf = (d: number) => TOP + (HIGHEST - d) * STEP;
export const pitchAt = (y: number) => HIGHEST - Math.round((y - TOP) / STEP);

export const HEAD = 1.18;
const MIN_SIZE = 0.1;
const MAX_SCALE = 7; // Pixel pro Tick
export const DEFAULT_SCALE = 56 / 48;
const MAX_BARS_VISIBLE = 4;
/** Rand links, damit ein Wiederholungszeichen vor dem ersten Takt Platz hat. */
const MARGIN = 26;

/**
 * Wie viele Pixel pro Tick die engste Stelle braucht, damit alle Zeichen in voller Größe
 * nebeneinander passen. Darunter werden sie verkleinert.
 */
export function densityOf(notes: readonly Note[], rests: readonly Rest[]): number {
  const slots = new Map<number, { before: number; after: number }>();
  const add = (e: Rest, accidental: boolean) => {
    const slot = slots.get(e.t) ?? { before: 0, after: 0 };
    slot.before = Math.max(slot.before, accidental ? 1.05 : 0);
    slot.after = Math.max(slot.after, HEAD + 0.15 + (isDotted(e.l) ? 0.5 : 0));
    slots.set(e.t, slot);
  };
  for (const n of notes) add(n, !!n.a);
  for (const r of rests) add(r, false);
  const ordered = [...slots].sort(([a], [b]) => a - b);
  let need = 0;
  for (let i = 1; i < ordered.length; i++) {
    const [t0, left] = ordered[i - 1]!;
    const [t1, right] = ordered[i]!;
    need = Math.max(need, ((left.after + right.before) * SPACE) / (t1 - t0));
  }
  return need;
}

/** Rechnet zwischen Zeit und waagrechter Position um. */
export class Metrics {
  readonly len: number;
  /** Größe der Notenzeichen, 1 = voll */
  readonly size: number;
  /** Abstand zwischen Taktstrich und erster Zählzeit */
  readonly lead: number;
  readonly barWidth: number;
  readonly width: number;
  private readonly offset: number;

  constructor(
    readonly scale: number,
    readonly meter: Meter,
    readonly pickup: number,
    readonly bars: number,
    density: number,
  ) {
    this.len = barLength(meter);
    this.size = Math.max(MIN_SIZE, Math.min(1, density ? scale / density : 1, scale * 2));
    this.lead = 1.25 * SPACE * this.size;
    this.barWidth = this.lead + this.len * scale;
    this.offset = MARGIN - pickupSkip(pickup, meter) * scale;
    this.width = bars * this.barWidth + this.offset + MARGIN;
  }

  /** Linke Kante des Notenkopfs */
  x(t: number): number {
    const bar = Math.floor(t / this.len);
    return this.offset + bar * this.barWidth + this.lead + (t - bar * this.len) * this.scale;
  }

  /** Taktstrich vor Takt `bar` */
  barX(bar: number): number {
    return bar === 0 ? MARGIN : this.offset + bar * this.barWidth;
  }

  barAt(x: number): number {
    return Math.max(0, Math.min(this.bars - 1, Math.floor((x - this.offset) / this.barWidth)));
  }

  /** Zeit an der Position x, passend zur Mitte eines Notenkopfs */
  tickAt(x: number): number {
    const left = x - (HEAD / 2) * SPACE * this.size;
    const bar = this.barAt(x);
    const rel = (left - this.offset - bar * this.barWidth - this.lead) / this.scale;
    return bar * this.len + Math.max(0, Math.min(this.len - 1, rel));
  }

  /** Taktstrich unter dem Finger. Schmal, damit die erste Zählzeit frei bleibt. */
  barlineAt(x: number, y: number): number | null {
    if (y < yOf(TOP_LINE + 1) || y > yOf(BOTTOM_LINE - 1)) return null;
    const index = Math.round((x - this.offset) / this.barWidth);
    const dx = x - this.barX(index);
    return index >= 0 && index <= this.bars && dx >= -14 && dx <= 5 ? index : null;
  }
}

/** Kleinster Zoom: höchstens vier Takte sichtbar. */
export function minScale(viewWidth: number, meter: Meter, density: number): number {
  const target = (viewWidth - MARGIN) / MAX_BARS_VISIBLE;
  let low = 0.01;
  let high = MAX_SCALE;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (new Metrics(mid, meter, 0, 1, density).barWidth < target) low = mid;
    else high = mid;
  }
  return high;
}
export const maxScale = MAX_SCALE;

export const headCenter = (m: Metrics, t: number) => m.x(t) + (HEAD / 2) * SPACE * m.size;

/** Umkreis der markierten Note, in dem man sie zum Ziehen anfassen kann. */
export const GRIP = 32;
/** Note unter dem Finger, die nächste gewinnt. */
export function hitNote(notes: readonly Note[], m: Metrics, x: number, y: number, reach: number, prefer?: Note | null): Note | null {
  let best: Note | null = null;
  let distance = Infinity;
  for (const n of notes) {
    const left = m.x(n.t);
    const cx = headCenter(m, n.t);
    const cy = yOf(n.r ? MIDDLE_LINE : n.d);
    if (Math.abs(y - cy) > (n.r ? Math.max(reach, 36) : reach)) continue;
    if (x < left - 14 || x > Math.max(left + 40, left + n.l * m.scale)) continue;
    const dist = Math.hypot(x - cx, y - cy) - (n === prefer ? 10 : 0);
    if (dist < distance) {
      best = n;
      distance = dist;
    }
  }
  return best;
}
