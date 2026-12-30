import { UserError } from '../model/errors';
import type { Accidental, Note } from '../model/types';
import { HIGHEST, LOWEST } from '../model/types';
import { clampPitch, snap } from './grid';
import { tieTarget } from './ties';
import { barLength, baseValue, dotted, isDotted, isTriplet, triplet, type Meter } from './time';

/** Wo eine Note steht: Taktart und Auftakt bestimmen Raster und Taktgrenzen. */
export interface Frame {
  meter: Meter;
  pickup: number;
}

export interface Edit {
  notes: Note[];
  /** die geänderte Note, danach markiert */
  note: Note;
}

/** Was die Palette gerade schreibt. */
export interface Palette {
  value: number;
  rest: boolean;
  dot: boolean;
  triplet: boolean;
  accidental: Accidental;
}

export const REST_PITCH = 34;
const NO_ROOM_FOR_REST = 'Hier steht schon eine Note.';
const TOO_LONG = 'Das passt nicht mehr in den Takt.';

const overlaps = (a: Note, b: Note) => a.t < b.t + b.l && b.t < a.t + a.l;

/** Note an der gezeigten Stelle, eingerastet. null = dort ist kein Platz. */
export function noteAt(p: Palette, t: number, d: number, frame: Frame): Note | null {
  const pos = snap(t, p.dot ? dotted(p.value) : p.triplet ? triplet(p.value) : p.value, frame.meter, frame.pickup);
  return (
    pos && { ...pos, d: p.rest ? REST_PITCH : clampPitch(d), a: p.rest ? 0 : p.accidental, r: p.rest, tie: false }
  );
}

/**
 * Setzt `note` ein, bei Änderungen anstelle von `old`. Geschriebene Noten bleiben immer stehen;
 * nur gesetzte Pausen weichen.
 */
function put(notes: readonly Note[], note: Note, old?: Note): Edit {
  const others = notes.filter((n) => n !== old);
  if (note.r && others.some((n) => !n.r && overlaps(n, note))) throw new UserError(NO_ROOM_FOR_REST);
  const same = others.find((n) => !n.r && !note.r && n.t === note.t && n.l === note.l && n.d === note.d);
  const kept = others.filter((n) => n !== same && !(n.r && overlaps(n, note)));
  return { notes: [...kept, note], note };
}

export const insertNote = (notes: readonly Note[], note: Note) => put(notes, note);
export const removeNote = (notes: readonly Note[], note: Note) => notes.filter((n) => n !== note);

/** Verschiebt eine Note; `t` und `d` sind die ungerundete Zielstelle. */
export function moveNote(notes: readonly Note[], old: Note, t: number, d: number, frame: Frame): Edit {
  const pos = moveTarget(old, t, d, frame);
  return pos.t === old.t && pos.d === old.d ? { notes: [...notes], note: old } : put(notes, pos, old);
}

export function moveTarget(old: Note, t: number, d: number, frame: Frame): Note {
  const pos = snap(t, old.l, frame.meter, frame.pickup);
  return { ...old, t: pos && pos.l === old.l ? pos.t : old.t, d: old.r ? old.d : clampPitch(d) };
}

/** Neue Länge bei gleichem Beginn. Nur Triolen rücken auf ihr eigenes Raster. */
export function changeLength(notes: readonly Note[], old: Note, l: number, frame: Frame): Edit {
  const len = barLength(frame.meter);
  let t = old.t;
  if (isTriplet(l) !== isTriplet(old.l)) {
    const pos = snap(old.t, l, frame.meter, frame.pickup);
    if (!pos || pos.l !== l) throw new UserError(TOO_LONG);
    t = pos.t;
  } else if ((t % len) + l > len) throw new UserError(TOO_LONG);
  return put(notes, { ...old, t, l }, old);
}

/** Palettenknopf bei markierter Note: anderer Wert, oder Wechsel zwischen Note und Pause. */
export function applyValue(notes: readonly Note[], old: Note, value: number, frame: Frame): Edit {
  if (baseValue(old.l) !== value) return changeLength(notes, old, value, frame);
  return put(notes, { ...old, r: !old.r, d: old.r ? old.d : REST_PITCH, a: 0, tie: false }, old);
}

export const toggleDot = (notes: readonly Note[], old: Note, frame: Frame) =>
  changeLength(notes, old, isDotted(old.l) ? baseValue(old.l) : dotted(baseValue(old.l)), frame);

export const toggleTriplet = (notes: readonly Note[], old: Note, frame: Frame) =>
  changeLength(notes, old, isTriplet(old.l) ? baseValue(old.l) : triplet(baseValue(old.l)), frame);

export const toggleAccidental = (notes: readonly Note[], old: Note, a: Accidental): Edit =>
  old.r ? { notes: [...notes], note: old } : put(notes, { ...old, a: old.a === a ? 0 : a }, old);

export function shiftOctave(notes: readonly Note[], old: Note, direction: 1 | -1): Edit {
  const d = old.d + 7 * direction;
  if (old.r) return { notes: [...notes], note: old };
  if (d < LOWEST || d > HIGHEST) throw new UserError(`Weiter ${direction > 0 ? 'hinauf' : 'hinunter'} geht es nicht.`);
  return put(notes, { ...old, d }, old);
}

export function toggleTie(notes: readonly Note[], old: Note): Edit {
  if (!old.tie && (old.r || !tieTarget(old, notes)))
    throw new UserError('Direkt danach muss eine Note gleicher Höhe stehen.');
  return put(notes, { ...old, tie: !old.tie }, old);
}

