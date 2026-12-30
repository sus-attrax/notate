import type { Note } from '../model/types';

/** Note, zu der ein Haltebogen von n führen kann: gleiche Höhe, schließt direkt an. */
export const tieTarget = (n: Note, notes: readonly Note[]) =>
  notes.find((m) => m !== n && !m.r && m.d === n.d && m.t === n.t + n.l && (!m.a || m.a === n.a));

/** Fasst gehaltene Noten zu einer langen Note zusammen (für Wiedergabe und Export). */
export function mergeTies(notes: readonly Note[]): Note[] {
  const absorbed = new Set<Note>();
  const out: Note[] = [];
  for (const n of [...notes].sort((a, b) => a.t - b.t)) {
    if (absorbed.has(n)) continue;
    let l = n.l;
    for (let cur = n; !cur.r && cur.tie; ) {
      const next = tieTarget(cur, notes);
      if (!next || absorbed.has(next)) break;
      absorbed.add(next);
      l += next.l;
      cur = next;
    }
    out.push(l === n.l ? n : { ...n, l, tie: false });
  }
  return out;
}
