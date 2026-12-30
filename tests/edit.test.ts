import { describe, expect, it } from 'vitest';
import * as edit from '../src/notation/edit';
import type { Note } from '../src/model/types';
import { inQuarters, n, rest } from './helpers';

const frame: edit.Frame = { meter: '4/4', pickup: 0 };
const palette: edit.Palette = { value: 48, rest: false, dot: false, triplet: false, accidental: 0 };
const shape = (notes: Note[]) => inQuarters([...notes].sort((a, b) => a.t - b.t || a.d - b.d));

describe('Schreiben', () => {
  it('rastet ein und übernimmt das Vorzeichen', () => {
    const note = edit.noteAt({ ...palette, accidental: 1 }, 60, 30, frame);
    expect(note).toEqual(n(1.5, 1, 30, { a: 1 }));
  });
  it('Pausen haben keine Höhe und kein Vorzeichen', () => {
    expect(edit.noteAt({ ...palette, rest: true, accidental: 1 }, 0, 40, frame)).toEqual(rest(0, 1));
  });
  it('punktiert und Triole', () => {
    expect(edit.noteAt({ ...palette, dot: true }, 0, 30, frame)!.l).toBe(72);
    expect(edit.noteAt({ ...palette, triplet: true }, 0, 30, frame)!.l).toBe(32);
  });
  it('lässt vorhandene Noten stehen', () => {
    const whole = n(0, 4, 30);
    expect(edit.insertNote([whole], n(1, 1, 35)).notes).toContain(whole);
  });
  it('dieselbe Note zweimal bleibt eine', () => {
    expect(edit.insertNote([n(0, 1, 30)], n(0, 1, 30, { a: 1 })).notes).toEqual([n(0, 1, 30, { a: 1 })]);
  });
  it('gleich lange Töne übereinander ergeben einen Akkord', () => {
    expect(edit.insertNote([n(0, 1, 30)], n(0, 1, 32)).notes).toHaveLength(2);
  });
  it('eine Note verdrängt gesetzte Pausen, eine Pause aber keine Note', () => {
    expect(shape(edit.insertNote([rest(0, 2)], n(1, 1)).notes)).toEqual([[1, 1]]);
    expect(() => edit.insertNote([n(0, 1)], rest(0, 2))).toThrow('schon eine Note');
  });
});

describe('Bearbeiten', () => {
  const note = n(3, 1, 30, { a: 1 });
  it('verschiebt in Zeit und Höhe, bleibt im Takt und im Tonumfang', () => {
    expect(edit.moveNote([note], note, 30, 32, frame).note).toEqual(n(0.5, 1, 32, { a: 1 }));
    expect(edit.moveNote([note], note, 185, 99, frame).note).toEqual(n(3, 1, 45, { a: 1 }));
  });
  it('ändert die Länge am selben Platz', () => {
    const early = n(0.25, 0.25);
    expect(edit.applyValue([early], early, 24, frame).note).toEqual(n(0.25, 0.5));
  });
  it('lehnt ab, was über den Taktstrich ginge', () => {
    expect(() => edit.applyValue([note], note, 96, frame)).toThrow('nicht mehr in den Takt');
    expect(() => edit.toggleDot([note], note, frame)).toThrow('nicht mehr in den Takt');
  });
  it('gleicher Wert schaltet zwischen Note und Pause um', () => {
    const r = edit.applyValue([note], note, 48, frame);
    expect(r.note).toEqual(rest(3, 1));
    expect(edit.applyValue(r.notes, r.note, 48, frame).note.r).toBe(false);
  });
  it('Punktierung und Triole lassen sich an- und ausschalten', () => {
    const a = n(1, 1);
    const dot = edit.toggleDot([a], a, frame);
    expect(dot.note.l).toBe(72);
    expect(edit.toggleDot(dot.notes, dot.note, frame).note).toEqual(a);
    const off = n(0.5, 0.5);
    const tri = edit.toggleTriplet([off], off, frame).note;
    expect([tri.l, tri.t % 16]).toEqual([16, 0]);
  });
  it('Vorzeichen: erneutes Antippen nimmt es weg', () => {
    expect(edit.toggleAccidental([note], note, 1).note.a).toBe(0);
    expect(edit.toggleAccidental([note], note, 2).note.a).toBe(2);
  });
  it('Oktave nur innerhalb des Tonumfangs', () => {
    expect(edit.shiftOctave([note], note, 1).note.d).toBe(37);
    const high = n(0, 1, 40);
    expect(() => edit.shiftOctave([high], high, 1)).toThrow('hinauf');
  });
  it('Haltebogen braucht eine Note gleicher Höhe danach', () => {
    const a = n(0, 1, 30), b = n(1, 1, 30);
    expect(edit.toggleTie([a, b], a).note.tie).toBe(true);
    expect(() => edit.toggleTie([a], a)).toThrow('gleicher Höhe');
  });
});
