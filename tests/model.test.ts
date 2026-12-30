import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { readBackup, writeBackup } from '../src/model/backup';
import { emptyScore, isListedRecording, newEntry } from '../src/model/entry';
import { History } from '../src/model/history';
import type { BackupV1 } from '../src/model/importV1';
import type { Score } from '../src/model/types';
import { changeMeter, setBarline, setPickup, usedBars, visibleBars } from '../src/notation/score';
import { Store } from '../src/storage/db';
import { n } from './helpers';

const dataUrl = (text: string) => ({ d: `data:audio/webm;codecs=opus;base64,${btoa(text)}`, t: 'audio/webm;codecs=opus' });

const prototypeBackup: BackupV1 = {
  app: 'notate',
  v: 1,
  folders: [{ id: 'f1', name: 'Band', scope: '' }, { id: 'f2', name: 'Technik', scope: 'plan' }],
  goals: [
    { id: 'g1', text: 'Etüde', created: 5, folder: 'f2', hist: [{ t: 10, v: 3 }] },
    { id: 'g2', text: 'Nie geöffnet', created: 6, hist: [] },
  ],
  recs: [
    { id: 'r1', title: 'Riff', created: 1, folder: 'f1', blob: dataUrl('ton'), dur: 3, notes: [{ t: 1, text: 'hier' }], takes: [{ blob: dataUrl('zwei'), dur: 2 }], tags: ['Szene'], pk: { p: [0.5, 1], dur: 3 } },
    { id: 'r2', title: 'Zum Ziel', blob: dataUrl('x'), dur: 1, notes: [], g: 'g1' },
    { id: 'r3', title: 'Ziel gelöscht', blob: dataUrl('y'), dur: 1, notes: [], g: 'weg' },
    { id: 'p1', kind: 'goal', g: 'g1', title: 'alt', notes: [], score: [{ t: 0, l: 1, d: 28, a: 0, r: false }] },
    { id: 't1', kind: 'theme', title: 'Mein Thema', ts: '3/4', key: -2, bpm: 120, unit: 1.5, pickup: 1, nbars: 12, choir: ['v1', 'weg'],
      score: [{ t: 2 / 3, l: 1 / 3, d: 30, a: -1, r: false, tie: true }], ch: { 0: 'C | G7', 1: '' }, mk: { 0: 'A', 2: ':‖' } },
    { id: 'v1', th: 't1', title: 'MT Var. 1', how: 'Umkehrung', bl: { 0: 's', 4: 'e', 5: '' } },
    { id: 'o1', kind: 'ostinato', title: 'Ostinato 1', cat: 'harmonisch', cs: 'moll' },
  ],
};
const file = (x: unknown) => new Blob([typeof x === 'string' ? x : JSON.stringify(x)]);

let store: Store;
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  store = await Store.open();
});

describe('Backup des Prototyps', () => {
  const imported = async () => {
    await readBackup(file(prototypeBackup), store);
    const { entries, folders } = await store.load();
    return { get: (id: string) => entries.find((e) => e.id === id)!, entries, folders };
  };

  it('übernimmt Aufnahmen mit Ton, Notizen und weiteren Aufnahmen', async () => {
    const { get, folders } = await imported();
    const r = get('r1');
    expect(r).toMatchObject({ kind: 'recording', title: 'Riff', folder: 'f1', tags: ['Szene'], notes: [{ t: 1, text: 'hier' }], waveform: { peaks: [0.5, 1], dur: 3 } });
    const main = await store.loadAudio(r.audio!.id);
    expect(await main!.text()).toBe('ton');
    expect(main!.type).toBe('audio/webm;codecs=opus');
    expect(await (await store.loadAudio(r.takes[0]!.id))!.text()).toBe('zwei');
    expect(folders).toEqual([{ id: 'f1', name: 'Band', scope: 'rec' }, { id: 'f2', name: 'Technik', scope: 'plan' }]);
  });
  it('führt Ziel und Ziel-Seite zusammen', async () => {
    const { get, entries } = await imported();
    expect(get('g1')).toMatchObject({ kind: 'goal', title: 'Etüde', folder: 'f2', ratings: [{ t: 10, v: 3 }] });
    expect(get('g1').score.notes).toHaveLength(1);
    expect(get('g2').kind).toBe('goal');
    expect(entries).toHaveLength(8);
  });
  it('Aufnahmen gelöschter Ziele tauchen wieder in der Liste auf', async () => {
    const { get } = await imported();
    expect(isListedRecording(get('r2'))).toBe(false);
    expect(get('r2').goalId).toBe('g1');
    expect(isListedRecording(get('r3'))).toBe(true);
  });
  it('rechnet Noten, Akkorde und Taktstriche um', async () => {
    const { get } = await imported();
    const t = get('t1');
    expect(t).toMatchObject({ kind: 'theme', meter: '3/4', key: -2, bpm: 120, beatUnit: 72, choir: ['v1'] });
    expect(t.score).toEqual({
      notes: [{ t: 32, l: 16, d: 30, a: -1, r: false, tie: true }],
      chords: { 0: ['C', '', 'G7'] },
      marks: { 0: 'A' },
      barlines: { 3: 'e' },
      barCount: 12,
      pickup: 48,
    });
    expect(get('v1')).toMatchObject({ kind: 'variation', themeId: 't1', technique: 'Umkehrung', score: { barlines: { 0: 's', 4: 'e' } } });
    expect(get('o1')).toMatchObject({ ostinatoType: 'harmonisch', chordView: 'moll' });
  });
  it('zweimal einlesen erzeugt keine Dubletten', async () => {
    await readBackup(file(prototypeBackup), store);
    expect((await imported()).entries).toHaveLength(8);
  });
});

describe('Eigenes Backup', () => {
  it('kommt unverändert zurück, auch der Ton', async () => {
    await readBackup(file(prototypeBackup), store);
    const before = await store.load();
    const backup = await writeBackup(before, (id) => store.loadAudio(id));
    expect(JSON.parse(await backup.text()).audio).toHaveLength(4);

    globalThis.indexedDB = new IDBFactory();
    store = await Store.open();
    await readBackup(backup, store);
    expect(await store.load()).toEqual(before);
    expect(await (await store.loadAudio('r1'))!.text()).toBe('ton');
  });
  it('funktioniert ohne Tonspuren und mit Zeilenumbrüchen im Text', async () => {
    const e = newEntry('recording', 'Zeile 1\nZeile 2 „äöü“');
    await readBackup(await writeBackup({ entries: [e], folders: [] }, async () => undefined), store);
    expect((await store.load()).entries).toEqual([e]);
  });
  it('ein abgeschnittenes Backup überschreibt nichts', async () => {
    const e = newEntry('theme', 'Neu');
    await store.saveEntry(e);
    const full = await (await writeBackup({ entries: [{ ...e, title: 'Alt' }], folders: [] }, async () => undefined)).text();
    await expect(readBackup(file(full.slice(0, -3)), store)).rejects.toThrow('beschädigt');
    expect((await store.load()).entries[0]!.title).toBe('Neu');
  });
  it('fremde und neuere Dateien werden verständlich abgelehnt', async () => {
    await expect(readBackup(file('hallo'), store)).rejects.toThrow('kein Notate-Backup');
    await expect(readBackup(file({ app: 'x' }), store)).rejects.toThrow('kein Notate-Backup');
    await expect(readBackup(file({ app: 'notate', v: 3 }), store)).rejects.toThrow('neueren Version');
  });
});

describe('Rückgängig', () => {
  const withNotes = (count: number) => ({
    ...emptyScore(),
    notes: Array.from({ length: count }, (_, i) => n(i, 1)),
  });
  const snap = (score: Score) => ({ score, meter: '4/4' as const, key: 0 });
  it('geht mehrstufig zurück, je Eintrag getrennt', () => {
    const h = new History();
    h.record('a', snap(withNotes(0)), snap(withNotes(1)));
    h.record('a', snap(withNotes(1)), snap(withNotes(2)));
    h.record('b', snap(withNotes(5)), snap(withNotes(6)));
    expect(h.undo('a')).toEqual(snap(withNotes(1)));
    expect(h.undo('a')).toEqual(snap(withNotes(0)));
    expect(h.undo('a')).toBeNull();
    expect(h.canUndo('b')).toBe(true);
  });
  it('umfasst Akkorde, Taktstriche, Formteile, Takt- und Tonart', () => {
    const h = new History();
    const score: Score = { ...withNotes(1), chords: { 0: ['C', '', '', ''] }, barlines: { 1: 'e' }, marks: { 0: 'A' } };
    const before = { score, meter: '3/4' as const, key: 2 };
    h.record('a', before, snap(emptyScore()));
    expect(h.undo('a')).toEqual(before);
  });
  it('merkt sich nichts, wenn sich nichts geändert hat', () => {
    const h = new History();
    h.record('a', newEntry('theme', 'alt'), newEntry('theme', 'neuer Titel'));
    expect(h.canUndo('a')).toBe(false);
  });
});

describe('Auftakt', () => {
  const filled: Score = { ...emptyScore(), notes: [n(0, 1)], chords: { 0: ['C', '', '', ''] }, barlines: { 1: 'e' }, marks: { 0: 'A' } };
  it('schiebt den Inhalt einen Takt nach hinten und beim Entfernen zurück', () => {
    const withPickup = setPickup(filled, 48, '4/4')!;
    expect(withPickup).toMatchObject({ pickup: 48, notes: [{ t: 192 }], chords: { 1: ['C', '', '', ''] }, barlines: { 2: 'e' }, marks: { 1: 'A' }, barCount: 9 });
    expect(setPickup(withPickup, 0, '4/4')).toEqual(filled);
  });
  it('lässt einen gefüllten Auftakt beim Entfernen stehen', () => {
    const s = { ...setPickup(filled, 48, '4/4')! };
    s.notes = [...s.notes, n(3, 1)];
    expect(setPickup(s, 0, '4/4')!.notes).toEqual(s.notes);
  });
  it('verkürzt nicht, wenn dabei Noten verschwinden würden', () => {
    const s = { ...emptyScore(), pickup: 96, notes: [n(2, 1)] };
    expect(setPickup(s, 48, '4/4')).toBeNull();
  });
  it('zählt benutzte Takte', () => {
    expect(usedBars(emptyScore(), '4/4')).toBe(1);
    expect(usedBars({ ...emptyScore(), chords: { 4: ['C', '', '', ''] } }, '4/4')).toBe(5);
  });
  it('hält immer einen leeren Takt zum Weiterschreiben bereit', () => {
    expect(visibleBars(emptyScore(), '4/4')).toBe(8);
    expect(visibleBars({ ...emptyScore(), notes: [n(28, 4)] }, '4/4')).toBe(9);
  });
  it('bleibt beim Wechsel der Taktart vor dem ersten vollen Takt', () => {
    const s: Score = { ...emptyScore(), pickup: 48, notes: [n(3, 1), n(4, 1)] };
    expect(changeMeter(s, '4/4', '3/4').notes.map((x) => x.t / 48)).toEqual([2, 3]);
    expect(changeMeter({ ...s, pickup: 0 }, '4/4', '3/4').notes).toEqual(s.notes);
  });
  it('Taktstriche lassen sich setzen und entfernen', () => {
    const s = setBarline(emptyScore(), 2, 'e');
    expect(s.barlines).toEqual({ 2: 'e' });
    expect(setBarline(s, 2, '').barlines).toEqual({});
  });
});
