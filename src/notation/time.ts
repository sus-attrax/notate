/** Zeit wird in ganzen Ticks gerechnet, damit Triolen exakt aufgehen. */
export const Q = 48; // Ticks pro Viertel

export const WHOLE = 4 * Q;
export const HALF = 2 * Q;
export const QUARTER = Q;
export const EIGHTH = Q / 2;
export const SIXTEENTH = Q / 4;
const THIRTYSECOND = Q / 8; // nur als Pause nach punktierten 16teln

export const NOTE_VALUES = [WHOLE, HALF, QUARTER, EIGHTH, SIXTEENTH] as const;
export const REST_VALUES = [WHOLE, HALF, QUARTER * 1.5, QUARTER, EIGHTH, SIXTEENTH, THIRTYSECOND];

export const quartersToTicks = (quarters: number) => Math.round(quarters * Q);

const TRIPLETS = new Set(NOTE_VALUES.map((v) => (v * 2) / 3));
const DOTTED = new Set(NOTE_VALUES.map((v) => v * 1.5));

export const isTriplet = (l: number) => TRIPLETS.has(l);
export const isDotted = (l: number) => DOTTED.has(l);
export const triplet = (l: number) => (l * 2) / 3;
export const dotted = (l: number) => l * 1.5;

/** Notenwert ohne Punkt und ohne Triole. */
export const baseValue = (l: number) => (isTriplet(l) ? (l * 3) / 2 : isDotted(l) ? (l * 2) / 3 : l);

export type Meter = '3/4' | '4/4' | '5/4' | '6/8' | '7/8' | '12/8';

/** Zählgruppen je Taktart. */
const GROUPS: Record<Meter, readonly number[]> = {
  '3/4': [3 * Q],
  '4/4': [4 * Q],
  '5/4': [3 * Q, 2 * Q],
  '6/8': [1.5 * Q, 1.5 * Q],
  '7/8': [Q, Q, 1.5 * Q],
  '12/8': [1.5 * Q, 1.5 * Q, 1.5 * Q, 1.5 * Q],
};

export const METERS = Object.keys(GROUPS) as Meter[];
export const isMeter = (x: unknown): x is Meter => typeof x === 'string' && Object.hasOwn(GROUPS, x);
export const restGroups = (m: Meter) => GROUPS[m];
/** Balken trennen den 4/4-Takt zusätzlich in der Mitte. */
export const beamGroups = (m: Meter): readonly number[] => (m === '4/4' ? [2 * Q, 2 * Q] : GROUPS[m]);

export const barLength = (m: Meter) => GROUPS[m].reduce((a, b) => a + b, 0);
/** Zahl der Akkordfelder: eines pro angefangenem Viertel. */
export const beatsPerBar = (m: Meter) => Math.ceil(barLength(m) / Q);
export const barOf = (t: number, m: Meter) => Math.floor(t / barLength(m));

/** Unsichtbarer Anfang des ersten Taktes bei einem Auftakt. */
export const pickupSkip = (pickup: number, m: Meter) =>
  pickup > 0 && pickup < barLength(m) ? barLength(m) - pickup : 0;
