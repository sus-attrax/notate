import type { Meter } from '../notation/time';

/** 0 = kein Zeichen, 1 = ♯, -1 = ♭, 2 = ♮ */
export type Accidental = 0 | 1 | -1 | 2;

export interface Note {
  /** Beginn in Ticks */
  t: number;
  /** Länge in Ticks */
  l: number;
  /** diatonische Stufe, 28 = c′ */
  d: number;
  a: Accidental;
  /** Pause */
  r: boolean;
  /** Haltebogen zur nächsten Note gleicher Höhe */
  tie: boolean;
}

/** Tiefste und höchste Stufe: e bis f′′′ (A3–C6, je drei Stufen erweitert). */
export const LOWEST = 23;
export const HIGHEST = 45;

/** s = Wiederholung Anfang, e = Wiederholung Ende, d = Doppelstrich, f = Schlussstrich */
export type Barline = 's' | 'e' | 'd' | 'f';
export type FormMark = 'A' | 'B' | 'C' | 'Intro' | 'Coda';

/** Alles, was „Rückgängig“ umfasst. Schlüssel der Records sind Taktnummern ab 0. */
export interface Score {
  notes: Note[];
  /** je Takt ein Feld pro Viertel, '' = leer */
  chords: Record<number, string[]>;
  marks: Record<number, FormMark>;
  /** Taktstrich n steht vor Takt n */
  barlines: Record<number, Barline>;
  barCount: number;
  /** Auftakt in Ticks, 0 = keiner */
  pickup: number;
}

export interface AudioRef {
  id: string;
  dur: number;
}

export interface TimedNote {
  t: number;
  text: string;
}

export interface Rating {
  t: number;
  v: number;
}

export type Kind = 'recording' | 'theme' | 'variation' | 'ostinato' | 'goal';
export type OstinatoType = '' | 'rhythmisch' | 'harmonisch' | 'methodisch';

export interface Entry {
  id: string;
  kind: Kind;
  title: string;
  created: number;
  folder: string;
  tags: string[];

  audio: AudioRef | null;
  takes: AudioRef[];
  notes: TimedNote[];
  waveform: { peaks: number[]; dur: number } | null;

  score: Score;
  meter: Meter;
  /** −7 (♭) bis 7 (♯) */
  key: number;
  bpm: number;
  /** Zählwert in Ticks */
  beatUnit: number;
  chordView: '' | 'dur' | 'moll';

  /** Variation: zugehöriges Thema und verwendete Mittel */
  themeId: string;
  technique: string;
  /** Aufnahme: zugeordnetes Übeziel */
  goalId: string;
  /** Übeziel: Bewertungen 1–5, höchstens eine pro Tag */
  ratings: Rating[];
  ostinatoType: OstinatoType;
  /** Thema: Variationen, die im Choral mitspielen */
  choir: string[];
}

export interface Folder {
  id: string;
  name: string;
  scope: 'rec' | 'plan';
}

export interface Library {
  entries: Entry[];
  folders: Folder[];
}
