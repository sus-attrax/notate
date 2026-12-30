import { describe, expect, it } from 'vitest';
import { autoRests } from '../src/notation/rests';
import { barLength, METERS, NOTE_VALUES, triplet, type Meter } from '../src/notation/time';
import { snap } from '../src/notation/grid';
import type { Note } from '../src/model/types';
import { inQuarters, n, rest } from './helpers';

const rests = (notes: Note[], meter: Meter, pickup = 0) => inQuarters(autoRests(notes, meter, pickup));

describe('automatische Pausen', () => {
  it('Viertel auf 2 im 4/4: Viertelpause auf 1, halbe Pause auf 3', () => {
    expect(rests([n(1, 1)], '4/4')).toEqual([[0, 1], [2, 2]]);
  });
  it('leere Takte bleiben leer', () => {
    expect(rests([], '4/4')).toEqual([]);
    expect(rests([n(4, 4)], '4/4')).toEqual([]);
  });
  it('Achtel auf 1 im 4/4', () => {
    expect(rests([n(0, 0.5)], '4/4')).toEqual([[0.5, 0.5], [1, 1], [2, 2]]);
  });
  it('16tel füllen erst zur Achtel, dann zum Viertel auf', () => {
    expect(rests([n(0, 0.25)], '4/4').slice(0, 2)).toEqual([[0.25, 0.25], [0.5, 0.5]]);
  });
  it('3/4 bekommt keine halbe Pause', () => {
    expect(rests([n(0, 1)], '3/4')).toEqual([[1, 1], [2, 1]]);
  });
  it('5/4 zählt 3+2', () => {
    expect(rests([n(0, 1)], '5/4')).toEqual([[1, 1], [2, 1], [3, 2]]);
  });
  it('6/8 nutzt punktierte Viertel', () => {
    expect(rests([n(0, 0.5)], '6/8')).toEqual([[0.5, 0.5], [1, 0.5], [1.5, 1.5]]);
  });
  it('7/8 zählt 2+2+3', () => {
    expect(rests([n(0, 1)], '7/8')).toEqual([[1, 1], [2, 1.5]]);
  });
  it('12/8 zählt vier punktierte Viertel', () => {
    expect(rests([n(1.5, 1.5)], '12/8')).toEqual([[0, 1.5], [3, 1.5], [4.5, 1.5]]);
  });
  it('gesetzte Pausen zählen als Inhalt', () => {
    expect(rests([rest(0, 2)], '4/4')).toEqual([[2, 2]]);
  });
  it('Triolen werden mit Triolenpausen gefüllt', () => {
    expect(rests([n(1 / 3, 1 / 3)], '4/4')).toEqual([[0, 0.333], [0.667, 0.333], [1, 1], [2, 2]]);
  });
  it('Vierteltriole über zwei Viertel', () => {
    expect(rests([n(0, 2 / 3)], '4/4')).toEqual([[0.667, 0.667], [1.333, 0.667], [2, 2]]);
  });
  it('der Auftakt beginnt nicht mit Pausen vor dem ersten Schlag', () => {
    expect(rests([n(3, 0.5)], '4/4', 48)).toEqual([[3.5, 0.5]]);
  });

  // Für jede Taktart und jede einrastbare Position muss der Takt lückenlos aufgehen.
  it.each(METERS)('%s geht mit jeder Note auf jeder Position genau auf', (meter) => {
    const len = barLength(meter);
    for (const value of NOTE_VALUES.flatMap((v) => [v, v * 1.5, triplet(v)]))
      for (let t = 0; t < 2 * len; t += 4) {
        const pos = snap(t, value, meter);
        if (!pos) continue;
        const note = { ...n(0, 1), ...pos };
        const bar = Math.floor(pos.t / len) * len;
        const all = [note, ...autoRests([note], meter)].sort((a, b) => a.t - b.t);
        let end = bar;
        for (const x of all) {
          expect(x.t).toBe(end);
          end = x.t + x.l;
        }
        expect(end).toBe(bar + len);
      }
  });
});
