import type { Accidental, Note } from '../src/model/types';
import { quartersToTicks } from '../src/notation/time';

/** Note mit Zeitangaben in Vierteln. Triolen: q(2/3) ist exakt darstellbar. */
export const n = (t: number, l: number, d = 28, extra: Partial<Note> = {}): Note => ({
  t: quartersToTicks(t),
  l: quartersToTicks(l),
  d,
  a: 0 as Accidental,
  r: false,
  tie: false,
  ...extra,
});
export const rest = (t: number, l: number) => n(t, l, 34, { r: true });

/** Ergebnis als [Beginn, Länge] in Vierteln, auf drei Stellen gerundet. */
export const inQuarters = (xs: { t: number; l: number }[]) => xs.map((x) => [round(x.t / 48), round(x.l / 48)]);
const round = (v: number) => Math.round(v * 1000) / 1000;
