import type { Note } from '../model/types';
import { barLength, isTriplet, pickupSkip, Q, REST_VALUES, restGroups, type Meter } from './time';
import { tripletGroups } from './triplets';

export interface Rest {
  t: number;
  l: number;
}

/** Füllt jeden Takt, in dem etwas steht, mit den passenden Pausen auf. */
export function autoRests(notes: readonly Note[], meter: Meter, pickup = 0): Rest[] {
  const len = barLength(meter);
  const skip = pickupSkip(pickup, meter);
  const triplets = tripletGroups(notes, meter);
  const out: Rest[] = [];

  const usedBars = new Set<number>();
  for (const n of notes)
    for (let b = Math.floor(n.t / len); b * len < n.t + n.l; b++) usedBars.add(b);

  for (const bar of [...usedBars].sort((a, b) => a - b)) {
    const start = bar * len;
    const end = start + len;
    let pos = bar === 0 ? skip : start;
    const busy = notes.filter((n) => n.t < end && n.t + n.l > pos).sort((a, b) => a.t - b.t);
    for (const n of [...busy, { t: end, l: 0 }]) {
      if (n.t > pos) out.push(...fillGap(pos, Math.min(n.t, end), start));
      pos = Math.max(pos, n.t + n.l);
    }
  }
  return out;

  function fillGap(from: number, to: number, barStart: number): Rest[] {
    const rests: Rest[] = [];
    let t = from;
    while (t < to) {
      const tri = triplets.find((g) => t >= g.start && t < g.end);
      if (tri) {
        const next = tri.start + (Math.floor((t - tri.start) / tri.unit) + 1) * tri.unit;
        const l = Math.min(next, to) - t;
        if (isTriplet(l) || REST_VALUES.includes(l)) rests.push({ t, l });
        t += l;
        continue;
      }
      const group = groupAt(t - barStart);
      const stop = Math.min(to, barStart + group.end, ...triplets.map((g) => g.start).filter((s) => s > t));
      const rel = t - barStart - group.start;
      const size = group.end - group.start;
      const fits = REST_VALUES.filter(
        (v) =>
          v <= stop - t &&
          (v !== 1.5 * Q || (size === 1.5 * Q && rel === 0)) && // punktierte Viertel nur als ganze Gruppe
          (v !== 2 * Q || size !== 3 * Q), // keine Halbe in einer Dreiergruppe
      );
      const l = fits.find((v) => rel % v === 0) ?? fits[0];
      if (l) rests.push({ t, l });
      t = l ? t + l : stop;
    }
    return rests;
  }

  function groupAt(rel: number) {
    let start = 0;
    for (const size of restGroups(meter)) {
      if (rel < start + size) return { start, end: start + size };
      start += size;
    }
    throw new Error('Position außerhalb des Taktes');
  }
}
