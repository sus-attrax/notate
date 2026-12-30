import type { Barline } from '../model/types';

/**
 * Reihenfolge der gespielten Takte. Ein Wiederholungsende springt einmal zurück: zum letzten
 * Wiederholungsanfang, sonst hinter das vorige Wiederholungsende, sonst zum Anfang.
 * Am Schlussstrich ist Schluss.
 */
export function playOrder(barlines: Record<number, Barline>, barCount: number, firstBar = 0): number[] {
  const order: number[] = [];
  const done = new Set<number>();
  let back = firstBar;
  for (let bar = firstBar; bar < barCount; ) {
    if (barlines[bar] === 's') back = bar;
    order.push(bar);
    const after = barlines[bar + 1];
    if (after === 'e') {
      if (!done.has(bar + 1)) {
        done.add(bar + 1);
        bar = back;
        continue;
      }
      back = bar + 1;
    }
    if (after === 'f') break;
    bar++;
  }
  return order;
}
