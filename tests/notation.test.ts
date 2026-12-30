import { describe, expect, it } from 'vitest';
import { beamedGroups } from '../src/notation/beams';
import { snap } from '../src/notation/grid';
import { alterOf, keyName, midiOf, pitchName } from '../src/notation/pitch';
import { playOrder } from '../src/notation/repeats';
import { mergeTies, tieTarget } from '../src/notation/ties';
import { tripletGroups } from '../src/notation/triplets';
import { baseValue, isTriplet, NOTE_VALUES, triplet, type Meter } from '../src/notation/time';
import { normalizeChord, parseSlots } from '../src/notation/chordSlots';
import type { Note } from '../src/model/types';
import { inQuarters, n, rest } from './helpers';

const beams = (notes: Note[], meter: Meter) => beamedGroups(notes, meter).map((g) => g.map((stem) => stem[0]!.t / 48));
const eighths = (count: number, from = 0) => Array.from({ length: count }, (_, i) => n(from + i / 2, 0.5));

describe('Notenwerte', () => {
  it('Triolen und Punktierungen sind ganze Ticks und umkehrbar', () => {
    for (const v of NOTE_VALUES) {
      expect(Number.isInteger(triplet(v)) && Number.isInteger(v * 1.5)).toBe(true);
      expect(isTriplet(triplet(v))).toBe(true);
      expect(baseValue(triplet(v))).toBe(v);
      expect(baseValue(v * 1.5)).toBe(v);
    }
  });
});

describe('Raster', () => {
  const at = (t: number, l: number, meter: Meter, pickup = 0) => {
    const s = snap(t * 48, Math.round(l * 48), meter, pickup * 48);
    return s && inQuarters([s])[0];
  };
  it('Viertel und Halbe rasten auf Achtel ein', () => {
    expect(at(0.6, 1, '4/4')).toEqual([0.5, 1]);
    expect(at(1.4, 2, '4/4')).toEqual([1.5, 2]);
  });
  it('16tel rasten auf 16tel ein', () => expect(at(0.3, 0.25, '4/4')).toEqual([0.25, 0.25]));
  it('Triolen rasten auf ihre Länge ein, auch im zweiten 7/8-Takt', () => {
    expect(at(0.4, 1 / 3, '4/4')).toEqual([0.333, 0.333]);
    expect(at(3.9, 1 / 3, '7/8')).toEqual([3.833, 0.333]);
  });
  it('keine Note überschreitet den Taktstrich', () => {
    expect(at(3.9, 1, '4/4')).toEqual([3, 1]);
    expect(at(2, 4, '3/4')).toEqual([0, 3]); // Ganze wird zur punktierten Halben
  });
  it('im Auftakt beginnt nichts vor dem ersten Schlag', () => {
    expect(at(0, 0.5, '4/4', 1)).toEqual([3, 0.5]);
    expect(at(0, 2, '4/4', 1)).toEqual([3, 1]);
  });
  it('Triolen, die länger als der Takt sind, werden abgelehnt', () => expect(at(0, 4 / 3, '3/4')).toBeNull());
});

describe('Balken', () => {
  it('höchstens vier Achtel, getrennt in der Taktmitte', () => {
    expect(beams(eighths(8), '4/4')).toEqual([[0, 0.5, 1, 1.5], [2, 2.5, 3, 3.5]]);
  });
  it('genau drei: die erste bekommt ein Fähnchen', () => {
    expect(beams(eighths(3), '4/4')).toEqual([[0.5, 1]]);
  });
  it('6/8, 7/8 und 12/8 verbinden Dreiergruppen', () => {
    expect(beams(eighths(6), '6/8')).toEqual([[0, 0.5, 1], [1.5, 2, 2.5]]);
    expect(beams(eighths(7), '7/8')).toEqual([[0, 0.5], [1, 1.5], [2, 2.5, 3]]);
    expect(beams(eighths(12), '12/8')).toHaveLength(4);
  });
  it('3/4: sechs Achtel als vier plus zwei', () => {
    expect(beams(eighths(6), '3/4')).toEqual([[0, 0.5, 1, 1.5], [2, 2.5]]);
  });
  it('Achtel, Viertel auf „und“, Achtel: nur Fähnchen', () => {
    expect(beams([n(0, 0.5), n(0.5, 1), n(1.5, 0.5)], '4/4')).toEqual([]);
  });
  it('Pausen unterbrechen den Balken', () => {
    expect(beams([n(0, 0.5), rest(0.5, 0.5), n(1, 0.5), n(1.5, 0.5)], '4/4')).toEqual([[1, 1.5]]);
  });
  it('Achteltriolen hängen zu dritt zusammen', () => {
    const tri = [0, 1, 2, 3, 4, 5].map((i) => n(i / 3, 1 / 3));
    expect(beamedGroups(tri, '4/4').map((g) => g.length)).toEqual([3, 3]);
  });
  it('Akkordtöne teilen sich einen Hals', () => {
    const [g] = beamedGroups([n(0, 0.5, 28), n(0, 0.5, 30), n(0.5, 0.5, 29)], '4/4');
    expect(g!.map((stem) => stem.length)).toEqual([2, 1]);
  });
});

describe('Triolengruppen', () => {
  const groups = (notes: Note[], m: Meter = '4/4') => tripletGroups(notes, m).map((g) => [g.start / 48, g.end / 48]);
  it('eine Gruppe je drei Noten', () => {
    expect(groups([n(0, 1 / 3), n(1 / 3, 1 / 3), n(2 / 3, 1 / 3)])).toEqual([[0, 1]]);
  });
  it('Swing: Viertel und Achtel unter einer Triole', () => {
    expect(groups([n(0, 2 / 3), n(2 / 3, 1 / 3)])).toEqual([[0, 1]]);
  });
  it('richtet sich am Taktanfang aus', () => {
    expect(groups([n(3.5, 1 / 3)], '7/8')).toEqual([[3.5, 4.5]]);
  });
});

describe('Haltebögen', () => {
  it('werden zu einer langen Note', () => {
    const notes = [n(3, 1, 30, { tie: true }), n(4, 2, 30, { tie: true }), n(6, 1, 30), n(7, 1, 30)];
    expect(inQuarters(mergeTies(notes))).toEqual([[3, 4], [7, 1]]);
  });
  it('gelten nur für gleiche Töne direkt danach', () => {
    const a = n(0, 1, 30, { tie: true });
    expect(tieTarget(a, [a, n(1, 1, 31)])).toBeUndefined();
    expect(tieTarget(a, [a, n(2, 1, 30)])).toBeUndefined();
    expect(tieTarget(a, [a, n(1, 1, 30, { a: 1 })])).toBeUndefined();
  });
});

describe('Tonart und Vorzeichen', () => {
  const F = 31, B = 34;
  it('Stufe 28 ist c′ (MIDI 60)', () => expect(midiOf(n(0, 1, 28), [], 0, '4/4')).toBe(60));
  it('Tonart gilt in allen Oktaven', () => {
    expect(midiOf(n(0, 1, F), [], 1, '4/4')).toBe(66);
    expect(midiOf(n(0, 1, F + 7), [], 1, '4/4')).toBe(78);
    expect(midiOf(n(0, 1, B), [], -1, '4/4')).toBe(70);
  });
  it('Vorzeichen gilt bis zum Taktende, nur in seiner Oktave', () => {
    const notes = [n(0, 1, F, { a: 1 }), n(1, 1, F), n(2, 1, F + 7), n(4, 1, F)];
    expect(notes.map((x) => alterOf(x, notes, 0, '4/4'))).toEqual([1, 1, 0, 0]);
  });
  it('Auflösungszeichen hebt Tonart und Vorzeichen auf', () => {
    const notes = [n(0, 1, F, { a: 2 }), n(1, 1, F), n(4, 1, F)];
    expect(notes.map((x) => alterOf(x, notes, 1, '4/4'))).toEqual([0, 0, 1]);
  });
  it('deutsche Namen', () => {
    expect([pitchName(B, 0), pitchName(B, -1), pitchName(F, 1), pitchName(30, -1)]).toEqual(['H', 'B', 'Fis', 'Es']);
    expect(keyName(0)).toBe('C-Dur · A-Moll');
    expect(keyName(-2)).toBe('B-Dur · G-Moll');
  });
});

describe('Wiederholungen', () => {
  it('ohne Zeichen der Reihe nach', () => expect(playOrder({}, 3)).toEqual([0, 1, 2]));
  it('springt zum Wiederholungsanfang', () => {
    expect(playOrder({ 1: 's', 3: 'e' }, 4)).toEqual([0, 1, 2, 1, 2, 3]);
  });
  it('ohne Anfangszeichen: zum Anfang, danach hinter die letzte Wiederholung', () => {
    expect(playOrder({ 2: 'e', 4: 'e' }, 5)).toEqual([0, 1, 0, 1, 2, 3, 2, 3, 4]);
  });
  it('endet am Schlussstrich', () => expect(playOrder({ 2: 'f' }, 4)).toEqual([0, 1]));
  it('Doppelstriche ändern nichts', () => expect(playOrder({ 1: 'd' }, 2)).toEqual([0, 1]));
});

describe('Akkordfelder', () => {
  it('liest die Schreibweisen des Prototyps', () => {
    expect(parseSlots('C | G7 |', 4)).toEqual(['C', '', 'G7', '']);
    expect(parseSlots('C G7', 4)).toEqual(['C', '', 'G7', '']);
    expect(parseSlots('Am7', 3)).toEqual(['Am7', '', '']);
  });
  it('schreibt Grund- und Basston groß', () => expect(normalizeChord('bb m7/f')).toBe('Bbm7/F'));
});
