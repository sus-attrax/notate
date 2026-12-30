import { UserError } from './errors';
import { base64ToBlob, blobToBase64 } from './base64';
import { audioRefs } from './entry';
import { importV1, type BackupV1 } from './importV1';
import type { Library } from './types';

const VERSION = 2;

/** Wohin eingelesene Daten geschrieben werden, normalerweise die Datenbank. */
export interface BackupTarget {
  saveAudio(id: string, blob: Blob): Promise<void>;
  /** Führt zusammen: gleiche IDs werden überschrieben. */
  merge(library: Library): Promise<void>;
}

/**
 * Eine JSON-Datei mit jeder Tonspur auf einer eigenen Zeile. So lässt sich auch ein sehr
 * großes Backup Stück für Stück schreiben und lesen, ohne alles im Speicher zu halten.
 */
export async function writeBackup(library: Library, loadAudio: (id: string) => Promise<Blob | undefined>): Promise<Blob> {
  const head = JSON.stringify({ app: 'notate', v: VERSION, created: Date.now(), ...library });
  const parts: BlobPart[] = [head.slice(0, -1), ',"audio":['];
  let first = true;
  for (const { id } of library.entries.flatMap(audioRefs)) {
    const blob = await loadAudio(id);
    if (!blob) continue;
    const line = JSON.stringify({ id, type: blob.type, data: await blobToBase64(blob) });
    parts.push(new Blob([first ? '\n' : ',\n', line]));
    first = false;
  }
  parts.push('\n]}');
  return new Blob(parts, { type: 'application/json' });
}

const NOT_A_BACKUP = 'Diese Datei ist kein Notate-Backup.';
const DAMAGED = 'Das Backup ist beschädigt oder unvollständig. Es wurde nichts überschrieben.';

export async function readBackup(file: Blob, target: BackupTarget): Promise<Library> {
  const start = await file.slice(0, 200).text();
  if (!/^\s*\{/.test(start)) throw new UserError(NOT_A_BACKUP);
  return /^\{"app":"notate","v":2,/.test(start) ? readV2(file, target) : readV1(file, target);
}

async function readV1(file: Blob, target: BackupTarget): Promise<Library> {
  const data = parse(await file.text(), NOT_A_BACKUP) as { app?: unknown; v?: unknown };
  if (data?.app !== 'notate') throw new UserError(NOT_A_BACKUP);
  if (data.v !== 1) throw new UserError('Dieses Backup stammt aus einer neueren Version. Bitte zuerst die App aktualisieren.');
  const { entries, folders, audio } = importV1(data as BackupV1);
  for (const a of audio) await target.saveAudio(a.id, a.blob);
  await target.merge({ entries, folders });
  return { entries, folders };
}

async function readV2(file: Blob, target: BackupTarget): Promise<Library> {
  let library: Library | undefined;
  let complete = false;
  for await (const line of lines(file)) {
    if (!library) {
      if (!line.endsWith(',"audio":[')) throw new UserError(DAMAGED);
      const { entries, folders } = parse(line + ']}', DAMAGED) as Library;
      library = { entries, folders };
    } else if (line === ']}') complete = true;
    else if (line) {
      const a = parse(line.replace(/,$/, ''), DAMAGED) as { id: string; type: string; data: string };
      await target.saveAudio(a.id, base64ToBlob(a.data, a.type));
    }
  }
  if (!library || !complete) throw new UserError(DAMAGED);
  await target.merge(library);
  return library;
}

function parse(text: string, message: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new UserError(message);
  }
}

async function* lines(file: Blob): AsyncGenerator<string> {
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  let chunks: string[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const pieces = value.split('\n');
    for (const piece of pieces.slice(0, -1)) {
      chunks.push(piece);
      yield chunks.join('');
      chunks = [];
    }
    chunks.push(pieces.at(-1)!);
  }
  yield chunks.join('');
}
