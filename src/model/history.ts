import type { Score } from './types';

const LIMIT = 100;

/** Mehrstufiges Rückgängig, je Notensystem (Eintrag) getrennt. */
export class History {
  private stacks = new Map<string, string[]>();

  /** Vor jeder Änderung aufrufen, mit dem Stand davor und danach. */
  record(entryId: string, before: Score, after: Score) {
    const old = JSON.stringify(before);
    if (old === JSON.stringify(after)) return;
    const stack = this.stacks.get(entryId) ?? [];
    stack.push(old);
    if (stack.length > LIMIT) stack.shift();
    this.stacks.set(entryId, stack);
  }

  canUndo(entryId: string) {
    return !!this.stacks.get(entryId)?.length;
  }

  undo(entryId: string): Score | null {
    const old = this.stacks.get(entryId)?.pop();
    return old ? (JSON.parse(old) as Score) : null;
  }
}
