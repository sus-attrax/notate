import { readBackup, writeBackup } from '../model/backup';
import type { Entry, Kind, Library } from '../model/types';
import type { Store } from '../storage/db';
import { download } from './download';
import { MicrophoneTest } from './MicrophoneTest';
import { toast, toastError } from './toast';

const KIND: Record<Kind, string> = {
  recording: 'Aufnahme',
  theme: 'Thema',
  variation: 'Variation',
  ostinato: 'Ostinato',
  goal: 'Übeziel',
};

interface Props {
  store: Store;
  library: Library;
  onReload(): Promise<void>;
  onNew(): void;
  onOpen(e: Entry): void;
}

/** Vorläufige Startseite: eine Liste mit allem. Die drei Bereiche kommen in Schritt 6. */
export function HomePage({ store, library, onReload, onNew, onOpen }: Props) {
  const restore = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    toast('Backup wird eingelesen …');
    const { entries } = await readBackup(file, store);
    await onReload();
    toast(entries.length === 1 ? '1 Eintrag übernommen' : `${entries.length} Einträge übernommen`);
  };
  const save = async () => {
    const blob = await writeBackup(library, (id) => store.loadAudio(id));
    download(blob, `Notate-Backup-${new Date().toISOString().slice(0, 10)}.json`);
  };
  return (
    <>
      <h1>Notate</h1>
      <button class="new" onClick={onNew}>
        + Neues Thema
      </button>
      <ul>
        {[...library.entries]
          .sort((a, b) => b.created - a.created)
          .map((e) => (
            <li key={e.id}>
              <button class="item" onClick={() => onOpen(e)}>
                {e.title}
                <small>
                  {KIND[e.kind]}
                  {e.score.notes.length > 0 && ` · ${e.score.notes.length} Noten`}
                </small>
              </button>
            </li>
          ))}
      </ul>
      <div class="row">
        <button onClick={() => save().catch(toastError)} disabled={!library.entries.length}>
          ⤓ Sichern
        </button>
        <label class="button">
          ⤒ Wiederherstellen
          <input type="file" accept=".json,application/json" onChange={(e) => restore(e.currentTarget).catch(toastError)} />
        </label>
      </div>
      <MicrophoneTest />
      <p class="mut">Version {__VERSION__}</p>
    </>
  );
}
