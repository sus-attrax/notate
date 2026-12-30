import { describe, expect, it } from 'vitest';
import { autoRests } from '../src/notation/rests';
import { METERS, type Meter } from '../src/notation/time';
import { densityOf, HEAD, headCenter, HEIGHT, hitNote, Metrics, minScale, pitchAt, SPACE, yOf } from '../src/render/metrics';
import { staffSvg } from '../src/render/staffSvg';
import type { Note } from '../src/model/types';
import { n } from './helpers';

const sixteenths = Array.from({ length: 32 }, (_, i) => n(i / 4, 0.25, 28 + (i % 9), { a: i % 5 ? 0 : 1 }));
const metrics = (notes: Note[], meter: Meter = '4/4', scale = 1, pickup = 0) =>
  new Metrics(scale, meter, pickup, 8, densityOf(notes, autoRests(notes, meter, pickup)));
const draw = (notes: Note[], m: Metrics) =>
  staffSvg({ notes, meter: m.meter, pickup: m.pickup, barlines: {}, metrics: m, fromBar: 0, toBar: 8 });

describe('Lage im Notensystem', () => {
  it.each(METERS)('%s: ein Tipp auf den Notenkopf ergibt dieselbe Zeit und Höhe', (meter) => {
    for (const pickup of [0, 24]) {
      const m = metrics([], meter, 1.3, pickup);
      for (let t = pickup ? m.len - pickup : 0; t < 3 * m.len; t += 12) expect(m.tickAt(headCenter(m, t))).toBeCloseTo(t);
    }
    for (let d = 23; d <= 45; d++) expect(pitchAt(yOf(d))).toBe(d);
  });
  it('Noten überlagern sich auch ganz herausgezoomt nicht', () => {
    const density = densityOf(sixteenths, []);
    const m = metrics(sixteenths, '4/4', minScale(300, '4/4', density));
    const head = HEAD * SPACE * m.size;
    expect(m.x(12) - m.x(0)).toBeGreaterThan(head);
    expect(m.barWidth * 4).toBeGreaterThanOrEqual(270);
  });
  it('die erste Zählzeit gehört nie zum Taktstrich', () => {
    for (const scale of [0.4, 1, 3]) {
      const m = metrics([], '4/4', scale);
      expect(m.barlineAt(headCenter(m, 192), yOf(34))).toBeNull();
      expect(m.barlineAt(m.barX(1) - 2, yOf(34))).toBe(1);
    }
  });
  it('trifft die nächste Note', () => {
    const notes = [n(0, 1, 30), n(1, 1, 30), n(1, 1, 33)];
    const m = metrics(notes);
    expect(hitNote(notes, m, headCenter(m, 48) + 4, yOf(33) + 5, 30)).toBe(notes[2]);
    expect(hitNote(notes, m, headCenter(m, 48), yOf(40), 30)).toBeNull();
  });
});

describe('Zeichnung', () => {
  it('Hälse und Balken bleiben auch bei extremen Sprüngen im Bild', () => {
    for (const notes of [[n(0, 0.5, 45), n(0.5, 0.5, 23)], [n(0, 0.5, 23), n(0.5, 0.5, 24)], [n(0, 1, 23), n(1, 1, 45)]]) {
      const ys = [...draw(notes, metrics(notes)).matchAll(/ y[12]="([-\d.]+)"/g)].map((x) => +x[1]!);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...ys)).toBeLessThanOrEqual(HEIGHT);
    }
  });
  it('zeichnet nur die verlangten Takte', () => {
    const svg = staffSvg({ notes: sixteenths, meter: '4/4', pickup: 0, barlines: {}, metrics: metrics(sixteenths), fromBar: 1, toBar: 2 });
    expect(svg.match(/#g-headBlack/g)).toHaveLength(16);
  });
  it('Triole am Balken nur mit Zahl, sonst mit Klammer', () => {
    const beamed = [0, 1, 2].map((i) => n(i / 3, 1 / 3));
    expect(draw(beamed, metrics(beamed))).not.toContain('bracket');
    const quarters = [0, 1, 2].map((i) => n((i * 2) / 3, 2 / 3));
    expect(draw(quarters, metrics(quarters))).toContain('bracket');
  });
});
