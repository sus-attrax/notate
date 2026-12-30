import type { Entry } from '../model/types';
import { keyName } from '../notation/pitch';
import { barLength, EIGHTH, isMeter, METERS, Q, type Meter } from '../notation/time';
import { GLYPHS, type GlyphName } from '../render/glyphs';
import { BOTTOM_LINE, HEIGHT, MIDDLE_LINE, SPACE, STRIP, TOP_LINE, yOf } from '../render/metrics';
import { glyph } from '../render/staffSvg';

const SHARPS = [38, 35, 39, 36, 33, 37, 34];
const FLATS = [34, 37, 33, 36, 32, 35, 31];
const SIGN = 14; // Breite eines Vorzeichens
const CLEF_WIDTH = 58;
const METER_WIDTH = 44;
const KEYS = Array.from({ length: 15 }, (_, i) => i - 7);
const GROUPING: Partial<Record<Meter, string>> = { '5/4': ' (3+2)', '7/8': ' (2+2+3)' };

const pickupName = (ticks: number) => (ticks % Q ? `${ticks / EIGHTH} Achtel` : `${ticks / Q} Viertel`);

function digits(text: string, center: number, d: number): string {
  const names = [...text].map((c) => `digit${c}` as GlyphName);
  const width = names.reduce((w, n) => w + GLYPHS[n].right, 0) * SPACE * 0.95;
  let x = center - width / 2;
  return names
    .map((n) => {
      const svg = glyph(n, x, yOf(d), 0.95);
      x += GLYPHS[n].right * SPACE * 0.95;
      return svg;
    })
    .join('');
}

interface Props {
  entry: Pick<Entry, 'key' | 'meter'> & { score: { pickup: number } };
  onKey(key: number): void;
  onMeter(meter: Meter): void;
  onPickup(ticks: number): void;
}

/** Feststehender Anfang des Systems. Schlüssel antippen: Tonart. Taktart antippen: Taktart und Auftakt. */
export function Clef({ entry, onKey, onMeter, onPickup }: Props) {
  const { key, meter } = entry;
  const { pickup } = entry.score;
  const keyWidth = CLEF_WIDTH + (key ? Math.abs(key) * SIGN + 4 : 0);
  const width = keyWidth + METER_WIDTH;
  let svg = `<rect class="strip" width="${width}" height="${STRIP}"/>`;
  for (let d = BOTTOM_LINE; d <= TOP_LINE; d += 2)
    svg += `<line class="staff" x1="0" x2="${width}" y1="${yOf(d)}" y2="${yOf(d)}" stroke-width="1.5"/>`;
  svg += glyph('clef', 3, yOf(32), 0.92);
  (key > 0 ? SHARPS : FLATS)
    .slice(0, Math.abs(key))
    .forEach((d, i) => (svg += glyph(key > 0 ? 'sharp' : 'flat', CLEF_WIDTH - 2 + i * SIGN, yOf(d), 0.8)));
  const [beats, unit] = meter.split('/') as [string, string];
  svg += digits(beats, keyWidth + METER_WIDTH / 2, MIDDLE_LINE + 2) + digits(unit, keyWidth + METER_WIDTH / 2, MIDDLE_LINE - 2);

  const change = (value: string) => (isMeter(value) ? onMeter(value) : onPickup(+value));
  return (
    <div class="clef" style={{ width: `${width}px` }}>
      <svg width={width} height={HEIGHT} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
      <select aria-label="Tonart" style={{ left: 0, width: `${keyWidth}px` }} value={key} onChange={(e) => onKey(+e.currentTarget.value)}>
        {KEYS.map((k) => (
          <option key={k} value={k}>
            {keyName(k)}
          </option>
        ))}
      </select>
      <select
        aria-label="Taktart und Auftakt"
        style={{ left: `${keyWidth}px`, width: `${METER_WIDTH}px` }}
        value={meter}
        onChange={(e) => {
          change(e.currentTarget.value);
          e.currentTarget.value = meter; // Auftakt ist eine Aktion, ausgewählt bleibt die Taktart
        }}
      >
        <optgroup label="Taktart">
          {METERS.map((m) => (
            <option key={m} value={m}>
              {m}
              {GROUPING[m]}
            </option>
          ))}
        </optgroup>
        <optgroup label="Auftakt">
          <option value="0">{pickup ? 'Auftakt entfernen' : 'Kein Auftakt'}</option>
          {Array.from({ length: barLength(meter) / EIGHTH - 1 }, (_, i) => (i + 1) * EIGHTH).map((p) => (
            <option key={p} value={p}>
              Auftakt: {pickupName(p)}
              {p === pickup ? ' ✓' : ''}
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}
