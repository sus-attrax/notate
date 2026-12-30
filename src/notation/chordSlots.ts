/** Akkorde eines Taktes: ein Feld pro Viertel. */

const CHORD_ROOT = /^[a-h]/;

/** Grundton und Basston groß schreiben, Leerzeichen entfernen. */
export const normalizeChord = (name: string) =>
  name
    .replace(/\s+/g, '')
    .replace(CHORD_ROOT, (c) => c.toUpperCase())
    .replace(/\/([a-h])/, (_, c: string) => '/' + c.toUpperCase());

/** Liest die Schreibweise des Prototyps: „C | G7 |“ oder gleichmäßig verteilt „C G7“. */
export function parseSlots(text: string, beats: number): string[] {
  const tokens = text.replace(/[.|]/g, ' | ').split(/\s+/).filter(Boolean);
  const slots = Array<string>(beats).fill('');
  if (tokens.length < beats && !tokens.includes('|'))
    tokens.forEach((c, i) => (slots[Math.floor((i * beats) / tokens.length)] = normalizeChord(c)));
  else tokens.slice(0, beats).forEach((c, i) => (slots[i] = c === '|' ? '' : normalizeChord(c)));
  return slots;
}
