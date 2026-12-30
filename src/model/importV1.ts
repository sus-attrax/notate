import { clampPitch } from '../notation/grid';
import { beatsPerBar, isMeter, Q, quartersToTicks } from '../notation/time';
import { parseSlots } from '../notation/chordSlots';
import { base64ToBlob } from './base64';
import { DEFAULT_BARS, DEFAULT_BPM, newEntry } from './entry';
import type { Accidental, AudioRef, Barline, Entry, Folder, FormMark, Kind, Note, OstinatoType, Score } from './types';

/** Backup des Prototyps: app "notate", v 1. Alles ist optional, der Prototyp hat Felder nur bei Bedarf angelegt. */
interface BlobV1 {
  d: string;
  t: string;
}
interface NoteV1 {
  t: number;
  l: number;
  d: number;
  a?: number;
  r?: boolean;
  tie?: boolean;
}
export interface RecV1 {
  id: string;
  title?: string;
  created?: number;
  kind?: string;
  th?: string;
  g?: string;
  folder?: string;
  cat?: string;
  how?: string;
  blob?: BlobV1 | null;
  dur?: number;
  notes?: { t: number; text: string }[];
  takes?: { blob: BlobV1 | null; dur: number }[];
  score?: NoteV1[];
  ch?: Record<string, string>;
  mk?: Record<string, string>;
  bl?: Record<string, string>;
  nbars?: number;
  ts?: string;
  pickup?: number;
  tags?: string[];
  cs?: string;
  pk?: { p: number[]; dur: number } | null;
  key?: number;
  bpm?: number;
  unit?: number;
  choir?: string[];
}
export interface BackupV1 {
  app: 'notate';
  v: 1;
  recs?: RecV1[];
  folders?: { id: string; name: string; scope?: string }[];
  goals?: { id: string; text: string; created?: number; folder?: string; hist?: { t: number; v: number }[] }[];
}

export interface Imported {
  entries: Entry[];
  folders: Folder[];
  audio: { id: string; blob: Blob }[];
}

const MARKS = ['A', 'B', 'C', 'Intro', 'Coda'];
const OSTINATO_TYPES = ['rhythmisch', 'harmonisch', 'methodisch'];

/** Gleiche Eingabe ergibt gleiche IDs: Mehrfaches Einlesen erzeugt keine Dubletten. */
export function importV1(backup: BackupV1): Imported {
  const recs = backup.recs ?? [];
  const goals = backup.goals ?? [];
  const audio: Imported['audio'] = [];
  const goalIds = new Set(goals.map((g) => g.id));
  const themeIds = new Set(recs.filter((r) => r.kind === 'theme').map((r) => r.id));
  const recIds = new Set(recs.map((r) => r.id));

  const folders: Folder[] = (backup.folders ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    scope: f.scope === 'plan' ? 'plan' : 'rec',
  }));

  // Ziel und Ziel-Seite waren im Prototyp zwei Datensätze, hier sind sie einer mit der ID des Ziels.
  const pages = new Map<string, RecV1>();
  for (const r of recs) if (r.kind === 'goal' && r.g && goalIds.has(r.g) && !pages.has(r.g)) pages.set(r.g, r);
  const goalEntries = goals.map((g) => ({
    ...convert(pages.get(g.id) ?? { id: g.id }, 'goal'),
    id: g.id,
    title: g.text,
    created: g.created ?? 0,
    folder: g.folder ?? '',
    goalId: '',
    ratings: (g.hist ?? []).map(({ t, v }) => ({ t, v })),
  }));

  const usedPages = new Set(pages.values());
  const others = recs.filter((r) => !usedPages.has(r)).map((r) => convert(r, kindOf(r)));
  return { entries: [...goalEntries, ...others], folders, audio };

  function kindOf(r: RecV1): Kind {
    if (r.th) return themeIds.has(r.th) ? 'variation' : 'theme'; // verwaiste Variation bleibt erreichbar
    if (r.kind === 'theme' || r.kind === 'ostinato' || r.kind === 'goal') return r.kind;
    return 'recording';
  }

  function takeAudio(id: string, blob: BlobV1 | null | undefined, dur = 0): AudioRef | null {
    if (!blob?.d) return null;
    audio.push({ id, blob: base64ToBlob(blob.d.slice(blob.d.lastIndexOf(',') + 1), blob.t) });
    return { id, dur };
  }

  function convert(r: RecV1, kind: Kind): Entry {
    const meter = isMeter(r.ts) ? r.ts : '4/4';
    return newEntry(kind, r.title || 'Ohne Titel', {
      id: r.id,
      created: r.created ?? 0,
      folder: r.folder ?? '',
      tags: r.tags ?? [],
      audio: takeAudio(r.id, r.blob, r.dur),
      takes: (r.takes ?? []).flatMap((t, i) => takeAudio(`${r.id}-${i + 2}`, t.blob, t.dur) ?? []),
      notes: (r.notes ?? []).map(({ t, text }) => ({ t, text })),
      waveform: r.pk?.p.length ? { peaks: r.pk.p, dur: r.pk.dur } : null,
      score: convertScore(r, beatsPerBar(meter)),
      meter,
      key: r.key ?? 0,
      bpm: r.bpm ?? DEFAULT_BPM,
      beatUnit: r.unit ? quartersToTicks(r.unit) : Q,
      chordView: r.cs === 'dur' || r.cs === 'moll' ? r.cs : '',
      themeId: kind === 'variation' ? r.th! : '',
      technique: r.how ?? '',
      goalId: kind === 'recording' && r.g && goalIds.has(r.g) ? r.g : '',
      ostinatoType: OSTINATO_TYPES.includes(r.cat ?? '') ? (r.cat as OstinatoType) : '',
      choir: (r.choir ?? []).filter((id) => recIds.has(id)),
    });
  }
}

function convertScore(r: RecV1, beats: number): Score {
  const marks: Score['marks'] = {};
  const barlines: Score['barlines'] = {};
  for (const [bar, m] of Object.entries(r.mk ?? {})) {
    if (MARKS.includes(m)) marks[+bar] = m as FormMark;
    // Ganz alte Einträge führen Taktstriche noch als Formteil.
    else if (r.bl) continue;
    else if (m === '‖:') barlines[+bar] = 's';
    else if (m === ':‖') barlines[+bar + 1] = 'e';
    else if (m.startsWith('Ende')) barlines[+bar + 1] = 'f';
  }
  for (const [i, b] of Object.entries(r.bl ?? {})) if (['s', 'e', 'd', 'f'].includes(b)) barlines[+i] = b as Barline;

  const chords: Score['chords'] = {};
  for (const [bar, text] of Object.entries(r.ch ?? {})) {
    const slots = parseSlots(text, beats);
    if (slots.some(Boolean)) chords[+bar] = slots;
  }
  return {
    notes: (r.score ?? []).map(convertNote).filter((n) => n.l > 0),
    chords,
    marks,
    barlines,
    barCount: r.nbars ?? DEFAULT_BARS,
    pickup: quartersToTicks(r.pickup ?? 0),
  };
}

const convertNote = (n: NoteV1): Note => ({
  t: Math.max(0, quartersToTicks(n.t)),
  l: quartersToTicks(n.l),
  d: clampPitch(n.d),
  a: [1, -1, 2].includes(n.a ?? 0) ? (n.a as Accidental) : 0,
  r: !!n.r,
  tie: !!n.tie,
});
