import { audioRefs } from '../model/entry';
import { UserError } from '../model/errors';
import type { BackupTarget } from '../model/backup';
import type { Entry, Folder, Library } from '../model/types';

const NAME = 'notate';
/** Bei jeder Änderung am Datenmodell erhöhen und in `upgrade` die alten Daten umstellen. */
const VERSION = 1;

type StoreName = 'entries' | 'folders' | 'audio';

function upgrade(db: IDBDatabase, from: number) {
  if (from < 1) {
    db.createObjectStore('entries', { keyPath: 'id' });
    db.createObjectStore('folders', { keyPath: 'id' });
    db.createObjectStore('audio'); // Tonspuren getrennt, damit Notenänderungen sie nicht neu schreiben
  }
}

export class Store implements BackupTarget {
  private constructor(private db: IDBDatabase) {}

  static open(): Promise<Store> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = (e) => upgrade(req.result, e.oldVersion);
      req.onblocked = () => reject(new UserError('Notate ist noch in einem anderen Fenster offen. Bitte dort schließen.'));
      req.onerror = () =>
        reject(
          new UserError(
            req.error?.name === 'VersionError'
              ? 'Die gespeicherten Daten stammen aus einer neueren Version. Bitte die App aktualisieren.'
              : 'Der Speicher auf diesem Gerät ist nicht erreichbar. Bitte kein privates Fenster benutzen.',
          ),
        );
      req.onsuccess = () => {
        req.result.onversionchange = () => req.result.close();
        resolve(new Store(req.result));
      };
    });
  }

  private run<T>(stores: StoreName[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(stores, mode);
      const req = work(tx);
      tx.oncomplete = () => resolve(req?.result as T);
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Speichern abgebrochen'));
    });
  }

  async load(): Promise<Library> {
    const [entries, folders] = await Promise.all([
      this.run<Entry[]>(['entries'], 'readonly', (tx) => tx.objectStore('entries').getAll()),
      this.run<Folder[]>(['folders'], 'readonly', (tx) => tx.objectStore('folders').getAll()),
    ]);
    return { entries, folders };
  }

  loadAudio(id: string) {
    return this.run<Blob | undefined>(['audio'], 'readonly', (tx) => tx.objectStore('audio').get(id));
  }

  async saveAudio(id: string, blob: Blob) {
    await this.run(['audio'], 'readwrite', (tx) => tx.objectStore('audio').put(blob, id));
  }

  /** Alles oder nichts: bricht ein Schreibvorgang ab, bleibt der alte Stand. */
  async merge({ entries, folders }: Library) {
    await this.run(['entries', 'folders'], 'readwrite', (tx) => {
      for (const e of entries) tx.objectStore('entries').put(e);
      for (const f of folders) tx.objectStore('folders').put(f);
    });
  }

  async saveEntry(entry: Entry) {
    await this.merge({ entries: [entry], folders: [] });
  }

  async deleteEntry(entry: Entry) {
    await this.run(['entries', 'audio'], 'readwrite', (tx) => {
      tx.objectStore('entries').delete(entry.id);
      for (const a of audioRefs(entry)) tx.objectStore('audio').delete(a.id);
    });
  }
}
