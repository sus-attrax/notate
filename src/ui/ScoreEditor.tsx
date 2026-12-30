import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { History } from '../model/history';
import type { Barline, Entry, Note } from '../model/types';
import * as edit from '../notation/edit';
import { clamp } from '../notation/grid';
import { changeMeter, setBarline, setPickup, visibleBars } from '../notation/score';
import { baseValue, dotted, EIGHTH, HALF, isDotted, isTriplet, QUARTER } from '../notation/time';
import { barlineSvg } from '../render/staffSvg';
import { BOTTOM_LINE, hitNote, SPACE, STRIP, TOP_LINE, yOf } from '../render/metrics';
import { Clef } from './Clef';
import { ValueIcon } from './Icon';
import { PaletteBar } from './PaletteBar';
import { StaffView, type StaffPoint } from './StaffView';
import { toast, toastError } from './toast';

const history = new History();
/** Der Finger verdeckt nichts: Die Vorschau schwebt so weit über ihm. */
const LIFT = 52;

type Tool = 'none' | 'write' | 'erase';

const BARLINES: ['' | Barline, string][] = [
  ['', 'Einfacher Taktstrich'],
  ['d', 'Doppelstrich'],
  ['s', 'Wiederholung Anfang'],
  ['e', 'Wiederholung Ende'],
  ['f', 'Schlussstrich'],
];
const BEAT_UNITS: [number, string][] = [
  [QUARTER, 'Viertel'],
  [EIGHTH, 'Achtel'],
  [dotted(QUARTER), 'Punktierte Viertel'],
  [HALF, 'Halbe'],
];

export function ScoreEditor({ entry, onChange }: { entry: Entry; onChange(e: Entry): void }) {
  const [tool, setTool] = useState<Tool>('none');
  const [selected, setSelected] = useState<Note | null>(null);
  const [palette, setPalette] = useState<edit.Palette>({ value: QUARTER, rest: false, dot: false, triplet: false, accidental: 0 });
  const [barline, setBarlineMenu] = useState<number | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<StaffView | null>(null);
  const { score, meter } = entry;
  const frame: edit.Frame = { meter, pickup: score.pickup };

  const change = (next: Partial<Entry>) => {
    const after = { ...entry, ...next };
    history.record(entry.id, entry, after);
    onChange(after);
  };
  const setNotes = (notes: Note[]) => change({ score: { ...score, notes } });

  /** Änderung an der markierten Note; geht sie nicht, sagt ein Hinweis warum. */
  const modify = (work: (note: Note) => edit.Edit) => {
    if (!selected) return;
    try {
      const { notes, note } = work(selected);
      setNotes(notes);
      setSelected(note);
    } catch (e) {
      toastError(e);
    }
  };

  const write = (note: Note | null) => {
    if (!note) return toast('Diese Triole passt nicht in den Takt.');
    try {
      setNotes(edit.insertNote(score.notes, note).notes);
      setTool('write');
      setSelected(null);
      setPalette((p) => ({ ...p, accidental: 0 }));
    } catch (e) {
      toastError(e);
    }
  };

  const tap = (p: StaffPoint) => {
    setBarlineMenu(null);
    if (p.y < STRIP) return; // Startpunkt der Wiedergabe: Schritt 4
    const hit = (reach: number) => hitNote(score.notes, p.metrics, p.x, p.y, reach, selected);
    if (tool === 'erase' && !selected) {
      const note = hit(36);
      if (note) return setNotes(edit.removeNote(score.notes, note));
    } else {
      const note = hit(tool === 'write' ? 20 : 30);
      if (note) return setSelected(note);
      if (selected) return setSelected(null);
    }
    const index = p.metrics.barlineAt(p.x, p.y);
    if (index !== null) return setBarlineMenu(index);
    if (tool === 'none') return toast('Zum Schreiben „Schreiben“ wählen, zum Ändern eine Note antippen.');
    write(edit.noteAt(palette, p.t, p.d, frame));
  };

  const move = (note: Note, t: number, d: number) => {
    const r = edit.moveNote(score.notes, note, t, d, frame);
    setNotes(r.notes);
    setSelected(r.note);
  };

  // Die Ansicht lebt länger als ein Rendern und ruft immer die aktuelle Fassung auf.
  const handlers = useRef({ tap, move });
  handlers.current = { tap, move };
  useLayoutEffect(() => {
    const v = (view.current = new StaffView(host.current!, {
      onTap: (p) => handlers.current.tap(p),
      onMove: (note, t, d) => handlers.current.move(note, t, d),
    }));
    return () => v.destroy();
  }, []);
  useLayoutEffect(() => {
    view.current?.update({ ...frame, notes: score.notes, barlines: score.barlines, bars: visibleBars(score, meter), selected });
  });

  const undo = () => {
    const before = history.undo(entry.id);
    if (!before) return;
    setSelected(null);
    setBarlineMenu(null);
    onChange({ ...entry, ...before });
  };

  const toggleTool = (t: Tool) => {
    setTool(tool === t ? 'none' : t);
    setSelected(null);
  };
  /** Die Palette zu benutzen schaltet auf Schreiben. */
  const adjust = (next: Partial<edit.Palette>) => {
    setTool('write');
    setPalette({ ...palette, ...next });
  };

  const shown: edit.Palette = selected
    ? { value: baseValue(selected.l), rest: selected.r, dot: isDotted(selected.l), triplet: isTriplet(selected.l), accidental: selected.a }
    : palette;
  const place = (value: number, rest: boolean) => (t: number, d: number) => edit.noteAt({ ...palette, value, rest }, t, d, frame);
  const label = `Notensystem, ${meter}-Takt, ${score.notes.filter((n) => !n.r).length} Noten`;

  return (
    <div class="score">
      <div class="tempo">
        <label class="unit">
          <ValueIcon value={baseValue(entry.beatUnit)} size={22} />
          {isDotted(entry.beatUnit) && '.'}
          <select aria-label="Zählwert" value={entry.beatUnit} onChange={(e) => onChange({ ...entry, beatUnit: +e.currentTarget.value })}>
            {BEAT_UNITS.map(([v, name]) => (
              <option key={v} value={v}>
                {name}
              </option>
            ))}
          </select>
        </label>
        =
        <input
          type="number"
          inputMode="numeric"
          aria-label="Tempo"
          value={entry.bpm}
          onChange={(e) => {
            const bpm = clamp(Math.round(+e.currentTarget.value) || entry.bpm, 30, 300);
            e.currentTarget.value = String(bpm);
            onChange({ ...entry, bpm });
          }}
        />
        {selected && !selected.r && (
          <span class="octave">
            <button aria-label="Oktave höher" onClick={() => modify((n) => edit.shiftOctave(score.notes, n, 1))}>
              8↑
            </button>
            <button aria-label="Oktave tiefer" onClick={() => modify((n) => edit.shiftOctave(score.notes, n, -1))}>
              8↓
            </button>
          </span>
        )}
      </div>

      <div class="system">
        <Clef
          entry={entry}
          onKey={(key) => change({ key })}
          onMeter={(m) => {
            setSelected(null);
            change({ meter: m, score: changeMeter(score, meter, m) });
          }}
          onPickup={(ticks) => {
            const next = setPickup(score, ticks, meter);
            if (!next) return toast('Im Auftakt stehen noch Noten oder Akkorde.');
            setSelected(null);
            change({ score: next });
          }}
        />
        <div ref={host} class="staff-view" role="img" aria-label={label} />
      </div>
      {barline !== null && (
        <div class="barlines" role="group" aria-label={`Taktstrich vor Takt ${barline + 1}`}>
          {BARLINES.map(([kind, name]) => (
            <button
              key={kind}
              aria-label={name}
              aria-pressed={(score.barlines[barline] ?? '') === kind}
              class={(score.barlines[barline] ?? '') === kind ? 'on' : ''}
              onClick={() => {
                change({ score: setBarline(score, barline, kind) });
                setBarlineMenu(null);
              }}
            >
              <svg
                width="44"
                height="44"
                viewBox={`${-SPACE * 2} ${yOf(TOP_LINE) - 6} ${SPACE * 3} ${yOf(BOTTOM_LINE) - yOf(TOP_LINE) + 12}`}
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: barlineSvg(kind || undefined, 0, 1) }}
              />
            </button>
          ))}
        </div>
      )}

      <PaletteBar
        shown={shown}
        active={!!selected || tool === 'write'}
        tie={selected && !selected.r ? { on: selected.tie } : null}
        drag={{
          over: (value, rest, x, y) => !!view.current!.preview(x, y - LIFT, place(value, rest)),
          drop: (value, rest, x, y) => {
            const note = view.current!.preview(x, y - LIFT, place(value, rest));
            view.current!.clearPreview();
            if (!note) return;
            setPalette((p) => ({ ...p, value, rest }));
            write(note);
          },
          cancel: () => view.current!.clearPreview(),
        }}
        onValue={(value) => {
          if (selected) modify((n) => edit.applyValue(score.notes, n, value, frame));
          else if (tool === 'write' && palette.value === value) adjust({ rest: !palette.rest });
          else adjust({ value, rest: false, dot: false, triplet: false });
        }}
        onDot={() => (selected ? modify((n) => edit.toggleDot(score.notes, n, frame)) : adjust({ dot: !palette.dot, triplet: false }))}
        onTriplet={() =>
          selected ? modify((n) => edit.toggleTriplet(score.notes, n, frame)) : adjust({ triplet: !palette.triplet, dot: false })
        }
        onAccidental={(a) =>
          selected
            ? modify((n) => edit.toggleAccidental(score.notes, n, a))
            : adjust({ accidental: palette.accidental === a ? 0 : a, rest: false })
        }
        onTie={() => modify((n) => edit.toggleTie(score.notes, n))}
      />

      <button class="undo" onClick={undo} disabled={!history.canUndo(entry.id)}>
        ↶ Rückgängig
      </button>
      <div class="tools">
        <button class={tool === 'write' ? 'on' : ''} aria-pressed={tool === 'write'} onClick={() => toggleTool('write')}>
          ✎ Schreiben
        </button>
        <button class={tool === 'erase' ? 'on erase' : ''} aria-pressed={tool === 'erase'} onClick={() => toggleTool('erase')}>
          ⌫ Radierer
        </button>
      </div>
    </div>
  );
}
