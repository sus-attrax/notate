import type { Note } from '../model/types';
import { barOf, type Meter } from './time';

const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
/** Reihenfolge der Vorzeichen als Stufen (0 = C). */
export const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];
export const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];

const step = (d: number) => ((d % 7) + 7) % 7;

const keyAlter = (d: number, key: number) =>
  key > 0 && SHARP_ORDER.slice(0, key).includes(step(d))
    ? 1
    : key < 0 && FLAT_ORDER.slice(0, -key).includes(step(d))
      ? -1
      : 0;

/**
 * Tatsächliche Veränderung einer Note: eigenes Zeichen, sonst das letzte Zeichen davor im
 * selben Takt auf derselben Höhe, sonst die Tonart.
 */
export function alterOf(n: Note, notes: readonly Note[], key: number, meter: Meter): -1 | 0 | 1 {
  let sign = n.a;
  if (!sign) {
    let at = -1;
    for (const m of notes)
      if (!m.r && m.a && m.d === n.d && m.t < n.t && m.t > at && barOf(m.t, meter) === barOf(n.t, meter)) {
        sign = m.a;
        at = m.t;
      }
  }
  return sign === 2 ? 0 : sign || keyAlter(n.d, key);
}

export const midiPitch = (d: number, alter: number) => SEMITONES[step(d)]! + alter + 12 * (Math.floor(d / 7) + 1);

export const midiOf = (n: Note, notes: readonly Note[], key: number, meter: Meter) =>
  midiPitch(n.d, alterOf(n, notes, key, meter));

const NAMES = {
  0: ['C', 'D', 'E', 'F', 'G', 'A', 'H'],
  1: ['Cis', 'Dis', 'Eis', 'Fis', 'Gis', 'Ais', 'His'],
  '-1': ['Ces', 'Des', 'Es', 'Fes', 'Ges', 'As', 'B'],
};
export const pitchName = (d: number, alter: -1 | 0 | 1) => NAMES[alter][step(d)]!;

const MAJOR = ['Ces', 'Ges', 'Des', 'As', 'Es', 'B', 'F', 'C', 'G', 'D', 'A', 'E', 'H', 'Fis', 'Cis'];
const MINOR = ['As', 'Es', 'B', 'F', 'C', 'G', 'D', 'A', 'E', 'H', 'Fis', 'Cis', 'Gis', 'Dis', 'Ais'];
export const keyName = (key: number) => `${MAJOR[key + 7]}-Dur · ${MINOR[key + 7]}-Moll`;
