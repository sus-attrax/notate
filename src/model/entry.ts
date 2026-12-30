import { Q } from '../notation/time';
import type { Entry, Kind, Score } from './types';

export const DEFAULT_BARS = 8;
export const DEFAULT_BPM = 90;

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const emptyScore = (): Score => ({
  notes: [],
  chords: {},
  marks: {},
  barlines: {},
  barCount: DEFAULT_BARS,
  pickup: 0,
});

export function newEntry(kind: Kind, title: string, extra: Partial<Entry> = {}): Entry {
  return {
    id: newId(),
    kind,
    title,
    created: Date.now(),
    folder: '',
    tags: [],
    audio: null,
    takes: [],
    notes: [],
    waveform: null,
    score: emptyScore(),
    meter: '4/4',
    key: 0,
    bpm: DEFAULT_BPM,
    beatUnit: Q,
    chordView: '',
    themeId: '',
    technique: '',
    goalId: '',
    ratings: [],
    ostinatoType: '',
    choir: [],
    ...extra,
  };
}

export const audioRefs = (e: Entry) => (e.audio ? [e.audio, ...e.takes] : e.takes);

/** Nur echte Aufnahmen ohne Übeziel stehen in der Liste „Aufnahmen“. */
export const isListedRecording = (e: Entry) => e.kind === 'recording' && !!e.audio && !e.goalId;
