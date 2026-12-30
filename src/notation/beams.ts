import type { Note } from '../model/types';
import { barLength, baseValue, beamGroups, isTriplet, QUARTER, type Meter } from './time';
import { tripletGroups } from './triplets';

/**
 * Welche Noten hängen an einem gemeinsamen Balken? Jede Gruppe enthält mindestens zwei
 * Zeitpunkte, je Zeitpunkt alle gleich langen Noten (Akkord). Übrige Achtel und 16tel
 * bekommen Fähnchen.
 */
export function beamedGroups(notes: readonly Note[], meter: Meter): Note[][][] {
  const triplets = tripletGroups(notes, meter);
  const byStem = new Map<string, Note[]>();
  for (const n of notes) {
    if (n.r) continue;
    const key = `${n.t}/${n.l}`;
    const stem = byStem.get(key);
    if (stem) stem.push(n);
    else byStem.set(key, [n]);
  }
  const rests = notes.filter((n) => n.r).map((n) => [n]);
  const stems = [...byStem.values(), ...rests].sort((a, b) => a[0]!.t - b[0]!.t);

  const out: Note[][][] = [];
  let run: Note[][] = [];
  const flush = () => {
    while (run.length) {
      let part = run.splice(0, 4);
      // Genau drei: die erste mit Fähnchen, die beiden anderen am Balken (nicht in Achteltakten).
      if (part.length === 3 && !isTriplet(part[0]![0]!.l) && !meter.endsWith('/8')) part = part.slice(1);
      if (part.length > 1) out.push(part);
    }
  };
  for (const stem of stems) {
    const n = stem[0]!;
    const beamable = !n.r && baseValue(n.l) < QUARTER;
    const prev = run.at(-1)?.[0];
    if (!(beamable && prev && prev.t + prev.l === n.t && groupKey(prev) === groupKey(n))) flush();
    if (beamable) run.push(stem);
  }
  flush();
  return out;

  function groupKey(n: Note): string {
    const tri = isTriplet(n.l) && triplets.find((g) => n.t >= g.start && n.t < g.end);
    if (tri) return `t${tri.start}`;
    const len = barLength(meter);
    const bar = Math.floor(n.t / len);
    let rel = n.t - bar * len;
    let i = 0;
    for (const size of beamGroups(meter)) {
      if (rel < size) break;
      rel -= size;
      i++;
    }
    return `${bar}:${i}`;
  }
}
