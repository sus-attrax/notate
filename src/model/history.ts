import type { Entry } from './types';

/** Noten, Akkorde, Taktstriche, Formteile und Auftakt, dazu Takt- und Tonart. */
export type Snapshot = Pick<Entry, 'score' | 'meter' | 'key'>;
const snapshot = ({ score, meter, key }: Snapshot) => JSON.stringify({ score, meter, key });

const LIMIT = 100;

/** Mehrstufiges Rückgängig, je Notensystem (Eintrag) getrennt. */
export class History {
  private stacks = new Map<string, string[]>();

  /** Bei jeder Änderung aufrufen, mit dem Stand davor und danach. */
  record(entryId: string, before: Snapshot, after: Snapshot) {
    const old = snapshot(before);
    if (old === snapshot(after)) return;
    const stack = this.stacks.get(entryId) ?? [];
    stack.push(old);
    if (stack.length > LIMIT) stack.shift();
    this.stacks.set(entryId, stack);
  }

  canUndo(entryId: string) {
    return !!this.stacks.get(entryId)?.length;
  }

  undo(entryId: string): Snapshot | null {
    const old = this.stacks.get(entryId)?.pop();
    return old ? (JSON.parse(old) as Snapshot) : null;
  }
}
