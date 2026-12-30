import type { Barline, Note } from '../model/types';
import { beamedGroups } from '../notation/beams';
import { autoRests, type Rest } from '../notation/rests';
import { tieTarget } from '../notation/ties';
import { barLength, baseValue, EIGHTH, HALF, isDotted, pickupSkip, Q, QUARTER, SIXTEENTH, WHOLE, type Meter } from '../notation/time';
import { tripletGroups } from '../notation/triplets';
import { GLYPHS, type GlyphName } from './glyphs';
import { BOTTOM_LINE, HEAD, headCenter, HEIGHT, type Metrics, MIDDLE_LINE, SPACE, STRIP, TOP_LINE, yOf } from './metrics';

/** Alle Zeichen einmal pro Seite; die Systeme verweisen nur darauf. */
export const GLYPH_DEFS = Object.entries(GLYPHS)
  .map(([name, g]) => `<path id="g-${name}" d="${g.d}"/>`)
  .join('');

const f = (v: number) => Math.round(v * 100) / 100;
export const glyph = (name: GlyphName, x: number, y: number, size: number, cls = '') =>
  `<use href="#g-${name}"${cls && ` class="${cls}"`} transform="translate(${f(x)} ${f(y)}) scale(${f(size * SPACE)})"/>`;
const line = (x1: number, y1: number, x2: number, y2: number, width: number, cls = '') =>
  `<line${cls && ` class="${cls}"`} x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke-width="${f(width)}"/>`;

const headGlyph = (l: number): GlyphName => {
  const base = baseValue(l);
  return base >= WHOLE ? 'headWhole' : base >= HALF ? 'headHalf' : 'headBlack';
};
const flags = (l: number) => (baseValue(l) <= SIXTEENTH ? 2 : baseValue(l) <= EIGHTH ? 1 : 0);
const ACCIDENTALS = { 1: 'sharp', '-1': 'flat', 2: 'natural' } as const;

/** Halslänge: schrumpft beim Herauszoomen nur wenig, sonst wirken die Noten gestaucht. */
const stemLength = (size: number) => SPACE * (2.1 + 1.4 * size);
const stemUp = (lowest: number, highest: number) => (lowest + highest) / 2 < MIDDLE_LINE;

export function restSvg({ t, l }: Rest, m: Metrics, cls: string): string {
  const base = baseValue(l);
  const name: GlyphName =
    base >= WHOLE ? 'rest1' : base >= HALF ? 'rest2' : base >= QUARTER ? 'rest4' : base >= EIGHTH ? 'rest8' : base >= SIXTEENTH ? 'rest16' : 'rest32';
  const x = m.x(t);
  const y = yOf(base >= WHOLE ? MIDDLE_LINE + 2 : MIDDLE_LINE);
  const dot = isDotted(l) ? glyph('dot', x + 1.35 * SPACE * m.size, yOf(MIDDLE_LINE + 1), m.size) : '';
  return `<g class="${cls}">${glyph(name, x, y, m.size)}${dot}</g>`;
}

interface Stem {
  notes: Note[]; // aufsteigend
  low: number;
  high: number;
}

export interface StaffInput {
  notes: readonly Note[];
  meter: Meter;
  pickup: number;
  barlines: Record<number, Barline>;
  metrics: Metrics;
  /** gezeichnet werden nur diese Takte */
  fromBar: number;
  toBar: number;
  selected?: Note | null;
  /** Vorschau beim Ziehen aus der Palette */
  ghost?: Note | null;
}

export function staffSvg(input: StaffInput): string {
  const { meter, pickup, barlines, metrics: m, fromBar, toBar, selected, ghost } = input;
  const len = barLength(meter);
  const all = ghost ? [...input.notes, ghost] : input.notes;
  const notes = all.filter((n) => n.t + n.l > fromBar * len && n.t < toBar * len);
  const { size } = m;
  const marked = (n: Note) => n === selected || n === ghost;
  let out = grid(m, fromBar, toBar, pickup) + bars(m, barlines, fromBar, toBar);

  for (const r of autoRests(notes, meter, pickup)) if (r.t >= fromBar * len) out += restSvg(r, m, 'auto');
  for (const n of notes) if (n.r) out += (marked(n) ? halo(m, n.t, MIDDLE_LINE) : '') + restSvg(n, m, marked(n) ? 'mark' : '');

  const stems = new Map<string, Stem>();
  for (const n of notes.filter((n) => !n.r).sort((a, b) => a.d - b.d)) {
    const key = `${n.t}/${n.l}`;
    const stem = stems.get(key);
    if (stem) {
      stem.notes.push(n);
      stem.high = n.d;
    } else stems.set(key, { notes: [n], low: n.d, high: n.d });
  }
  const stemOf = (n: Note) => stems.get(`${n.t}/${n.l}`)!;

  // Balken geben ihren Noten die Halsrichtung vor.
  const tops: { start: number; end: number; y: number; up: boolean; count: number }[] = [];
  const beamed = new Set<Stem>();
  for (const group of beamedGroups(notes, meter)) {
    const members = group.map(([n]) => stemOf(n!));
    const bottom = Math.max(...members.map((s) => yOf(s.low))) + stemLength(size);
    const top = Math.min(...members.map((s) => yOf(s.high))) - stemLength(size);
    const up = bottom > HEIGHT - 4 || stemUp(Math.min(...members.map((s) => s.low)), Math.max(...members.map((s) => s.high)));
    const y = up ? Math.max(STRIP + 6, top) : bottom;
    out += beam(members, up, y);
    for (const s of members) {
      beamed.add(s);
      out += heads(s, up);
    }
    const last = members.at(-1)!.notes[0]!;
    tops.push({ start: members[0]!.notes[0]!.t, end: last.t + last.l, y, up, count: members.length });
  }
  for (const s of stems.values()) {
    if (beamed.has(s)) continue;
    const up = stemUp(s.low, s.high);
    const l = s.notes[0]!.l;
    out += heads(s, up);
    if (baseValue(l) >= WHOLE) continue;
    const x = stemX(s, up);
    const end = up ? yOf(s.high) - stemLength(size) : yOf(s.low) + stemLength(size);
    out += line(x, yOf(up ? s.low : s.high) + (up ? -1 : 1) * 0.168 * SPACE * size, x, end, stemWidth());
    if (flags(l)) out += glyph(`flag${flags(l) === 2 ? 16 : 8}${up ? 'Up' : 'Down'}`, x - stemWidth() / 2, end, size);
  }
  for (const n of notes) if (n.tie && !n.r) out += tie(n);
  return out + triplets();

  function stemWidth() {
    return Math.max(1, 0.12 * SPACE * size);
  }
  function stemX(s: Stem, up: boolean) {
    return m.x(s.notes[0]!.t) + (up ? HEAD * SPACE * size - stemWidth() / 2 : stemWidth() / 2);
  }

  function heads(s: Stem, up: boolean): string {
    const name = headGlyph(s.notes[0]!.l);
    const width = GLYPHS[name].right * SPACE * size;
    const left = m.x(s.notes[0]!.t);
    const shifted = new Set<Note>();
    // Sekunden im Akkord: jeder zweite Kopf rutscht auf die andere Halsseite.
    const order = up ? s.notes : [...s.notes].reverse();
    order.forEach((n, i) => {
      const prev = order[i - 1];
      if (prev && Math.abs(prev.d - n.d) <= 1 && !shifted.has(prev)) shifted.add(n);
    });
    let svg = '';
    let column = 0;
    let previous = Infinity;
    for (const n of [...s.notes].reverse()) {
      const x = left + (shifted.has(n) ? (up ? 1 : -1) * (width - stemWidth()) : 0);
      const y = yOf(n.d);
      const reach = 0.35 * SPACE * size;
      for (let d = BOTTOM_LINE - 2; d >= n.d; d -= 2) svg += line(x - reach, yOf(d), x + width + reach, yOf(d), 1.5, 'staff');
      for (let d = TOP_LINE + 2; d <= n.d; d += 2) svg += line(x - reach, yOf(d), x + width + reach, yOf(d), 1.5, 'staff');
      if (marked(n)) svg += halo(m, n.t, n.d);
      let inner = glyph(name, x, y, size);
      if (n.a) {
        column = previous - n.d < 6 ? column + 1 : 0;
        previous = n.d;
        const sign = ACCIDENTALS[n.a];
        inner += glyph(sign, left - (GLYPHS[sign].right + 0.18 + column * 1.05) * SPACE * size, y, size);
      }
      if (isDotted(n.l)) inner += glyph('dot', x + width + 0.3 * SPACE * size, yOf(n.d % 2 ? n.d : n.d + 1), size);
      svg += `<g${marked(n) ? ' class="mark"' : ''}>${inner}</g>`;
    }
    return svg;
  }

  function beam(members: Stem[], up: boolean, y: number): string {
    const xs = members.map((s) => stemX(s, up));
    const thick = Math.max(2, 0.5 * SPACE * size);
    const inward = up ? 1 : -1;
    const bar = (x1: number, x2: number, level: number) => {
      const cy = y + inward * (thick / 2 + level * thick * 1.5);
      return line(x1 - stemWidth() / 2, cy, x2 + stemWidth() / 2, cy, thick);
    };
    let svg = bar(xs[0]!, xs.at(-1)!, 0);
    members.forEach((s, i) => {
      svg += line(xs[i]!, yOf(up ? s.low : s.high) - inward * 0.168 * SPACE * size, xs[i]!, y, stemWidth());
      const double = (j: number) => !!members[j] && flags(members[j].notes[0]!.l) === 2;
      if (!double(i)) return;
      if (double(i + 1)) svg += bar(xs[i]!, xs[i + 1]!, 1);
      else if (!double(i - 1)) {
        const stub = HEAD * SPACE * size * (i < members.length - 1 ? 1 : -1);
        svg += bar(Math.min(xs[i]!, xs[i]! + stub), Math.max(xs[i]!, xs[i]! + stub), 1);
      }
    });
    return svg;
  }

  function tie(n: Note): string {
    const next = tieTarget(n, all);
    if (!next) return '';
    const below = stemUp(stemOf(n).low, stemOf(n).high);
    const dir = below ? 1 : -1;
    const x1 = m.x(n.t) + HEAD * SPACE * size * 0.75;
    const x2 = m.x(next.t) + HEAD * SPACE * size * 0.25;
    const y = yOf(n.d) + dir * SPACE * (0.35 + 0.3 * size);
    const mid = (x1 + x2) / 2;
    const bow = dir * SPACE * 0.6;
    return `<path class="tie" d="M${f(x1)} ${f(y)}Q${f(mid)} ${f(y + bow)} ${f(x2)} ${f(y)}Q${f(mid)} ${f(y + bow * 1.35)} ${f(x1)} ${f(y)}Z"/>`;
  }

  function triplets(): string {
    let svg = '';
    for (const g of tripletGroups(notes, meter)) {
      const x1 = m.x(g.start);
      const x2 = m.x(g.end - g.unit) + HEAD * SPACE * size;
      const text = Math.max(11, 17 * size);
      const b = tops.find((b) => b.start === g.start && b.end === g.end && b.count === 3);
      if (b) {
        svg += `<text class="three" x="${f((x1 + x2) / 2)}" y="${f(b.up ? b.y - 5 : b.y + text)}" font-size="${f(text)}">3</text>`;
        continue;
      }
      const inside = notes.filter((n) => !n.r && n.t < g.end && n.t + n.l > g.start).map(stemOf);
      const top = Math.min(
        yOf(TOP_LINE),
        ...inside.map((s) => yOf(s.high) - (stemUp(s.low, s.high) && s.notes[0]!.l < WHOLE ? stemLength(size) : 0.6 * SPACE)),
      );
      const y = Math.max(STRIP + 12, top - 14);
      const mid = (x1 + x2) / 2;
      const gap = text * 0.55;
      svg += `<path class="bracket" d="M${f(x1)} ${f(y + 6)}V${f(y)}H${f(mid - gap)}M${f(mid + gap)} ${f(y)}H${f(x2)}V${f(y + 6)}"/>`;
      svg += `<text class="three" x="${f(mid)}" y="${f(y + text * 0.35)}" font-size="${f(text)}">3</text>`;
    }
    return svg;
  }
}

const halo = (m: Metrics, t: number, d: number) =>
  `<circle class="halo" cx="${f(headCenter(m, t))}" cy="${f(yOf(d))}" r="${f(Math.max(12, SPACE * m.size))}"/>`;

/** Notenlinien, Taktnummern und feine Hilfslinien auf den Zählzeiten. */
function grid(m: Metrics, from: number, to: number, pickup: number): string {
  const x1 = from === 0 ? 0 : m.barX(from);
  const x2 = to >= m.bars ? m.width : m.barX(to);
  let out = `<rect class="strip" x="${f(x1)}" y="0" width="${f(x2 - x1)}" height="${STRIP}"/>`;
  for (let d = BOTTOM_LINE; d <= TOP_LINE; d += 2) out += line(x1, yOf(d), x2, yOf(d), 1.5, 'staff');
  const beat = m.meter.endsWith('/8') ? EIGHTH : Q;
  const first = pickupSkip(pickup, m.meter);
  for (let bar = from; bar < to; bar++) {
    const number = first ? bar || '' : bar + 1;
    out += `<text class="number" x="${f(m.barX(bar) + 4)}" y="17">${number}</text>`;
    if (beat * m.scale < 18) continue;
    for (let t = beat; t < m.len; t += beat) {
      if (bar === 0 && t <= first) continue;
      const x = headCenter(m, bar * m.len + t);
      out += line(x, yOf(TOP_LINE), x, yOf(BOTTOM_LINE), 1, 'beat');
    }
  }
  return out;
}

function bars(m: Metrics, barlines: Record<number, Barline>, from: number, to: number): string {
  let out = '';
  for (let i = from; i <= Math.min(to, m.bars); i++) {
    const kind = barlines[i];
    if (kind || i > 0) out += barlineSvg(kind, m.barX(i), Math.max(0.5, m.size));
  }
  return out;
}

export function barlineSvg(kind: Barline | undefined, x: number, size: number): string {
  const stroke = (dx: number, width: number) =>
    line(x + dx * SPACE * size, yOf(TOP_LINE), x + dx * SPACE * size, yOf(BOTTOM_LINE), Math.max(1.5, width * SPACE * size), 'bar');
  const dots = (dx: number) =>
    [MIDDLE_LINE - 1, MIDDLE_LINE + 1].map((d) => glyph('dot', x + dx * SPACE * size, yOf(d), size)).join('');
  switch (kind) {
    case 's':
      return stroke(-1.1, 0.35) + stroke(-0.65, 0.1) + dots(-0.45); // links vom ersten Vorzeichen
    case 'e':
      return dots(-1.05) + stroke(-0.45, 0.1) + stroke(0, 0.35);
    case 'd':
      return stroke(-0.35, 0.1) + stroke(0, 0.1);
    case 'f':
      return stroke(-0.45, 0.1) + stroke(0, 0.35);
    default:
      return stroke(0, 0.05);
  }
}

/** Symbol für die Palette. */
export function valueIcon(value: number, rest: boolean): string {
  if (rest) {
    const name = ({ [WHOLE]: 'rest1', [HALF]: 'rest2', [QUARTER]: 'rest4', [EIGHTH]: 'rest8', [SIXTEENTH]: 'rest16' } as Record<number, GlyphName>)[value]!;
    const w = GLYPHS[name].right * SPACE;
    const ledger = value >= HALF ? line(20 - w / 2 - 5, 30, 20 + w / 2 + 5, 30, 1.5) : '';
    return ledger + glyph(name, 20 - w / 2, 30, 1);
  }
  const name = headGlyph(value);
  const w = GLYPHS[name].right * SPACE;
  const count = flags(value);
  const x = 20 - w / 2 - (count ? 5 : 0);
  const y = value >= WHOLE ? 30 : 47;
  if (value >= WHOLE) return glyph(name, x, y, 1);
  const stem = x + w - 1.3;
  return glyph(name, x, y, 1) + line(stem, y - 4, stem, 3, 2.6) + (count ? glyph(count === 2 ? 'flag16Up' : 'flag8Up', stem - 1.3, 3, 0.85) : '');
}
