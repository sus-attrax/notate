import { useRef } from 'preact/hooks';
import type { Accidental } from '../model/types';
import type { Palette } from '../notation/edit';
import { EIGHTH, HALF, NOTE_VALUES, QUARTER, SIXTEENTH, WHOLE } from '../notation/time';
import { Sign, ValueIcon } from './Icon';

const NAMES: Record<number, string> = { [WHOLE]: 'Ganze', [HALF]: 'Halbe', [QUARTER]: 'Viertel', [EIGHTH]: 'Achtel', [SIXTEENTH]: 'Sechzehntel' };
const SIGNS = [
  [1, 'sharp', 'Kreuz'],
  [-1, 'flat', 'B-Vorzeichen'],
  [2, 'natural', 'Auflösungszeichen'],
] as const;

export interface DragHandlers {
  /** true, wenn die Vorschau im Notensystem steht */
  over(value: number, rest: boolean, x: number, y: number): boolean;
  drop(value: number, rest: boolean, x: number, y: number): void;
  cancel(): void;
}

interface Props {
  /** Werte der markierten Note oder das, was gerade geschrieben wird */
  shown: Palette;
  /** false: kein Wert hervorgehoben (neutral) */
  active: boolean;
  tie: { on: boolean } | null;
  drag: DragHandlers;
  onValue(value: number): void;
  onDot(): void;
  onTriplet(): void;
  onAccidental(a: Accidental): void;
  onTie(): void;
}

export function PaletteBar({ shown, active, tie, drag, onValue, onDot, onTriplet, onAccidental, onTie }: Props) {
  const lit = (on: boolean) => ({ class: on ? 'on' : '', 'aria-pressed': on });
  return (
    <div class="palette">
      <div class="values">
        {NOTE_VALUES.map((value) => {
          const on = active && shown.value === value;
          return <ValueButton key={value} value={value} rest={on && shown.rest} on={on} drag={drag} onTap={() => onValue(value)} />;
        })}
      </div>
      <div class="modifiers">
        <button {...lit(active && shown.dot)} onClick={onDot}>
          Punktiert
        </button>
        <button {...lit(active && shown.triplet)} onClick={onTriplet}>
          Triole
        </button>
        {SIGNS.map(([a, name, label]) => (
          <button key={a} {...lit(active && shown.accidental === a)} aria-label={label} onClick={() => onAccidental(a)}>
            <Sign name={name} />
          </button>
        ))}
        {tie && (
          <button {...lit(tie.on)} aria-label="Haltebogen" onClick={onTie}>
            <svg width="24" height="44" viewBox="0 0 24 44" aria-hidden="true">
              <path d="M1 26Q12 12 23 26Q12 16 1 26Z" fill="currentColor" stroke="currentColor" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

function ValueButton({ value, rest, on, drag, onTap }: { value: number; rest: boolean; on: boolean; drag: DragHandlers; onTap(): void }) {
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const floating = useRef<HTMLDivElement>(null);
  const float = (x: number, y: number, visible: boolean) => {
    const el = floating.current!;
    el.style.transform = `translate(${x - 20}px, ${y - 90}px)`;
    el.hidden = !visible;
  };
  return (
    <button
      class={on ? 'on' : ''}
      aria-pressed={on}
      aria-label={NAMES[value] + (rest ? 'pause' : 'note')}
      onPointerDown={(e) => {
        if (e.button) return;
        suppressClick.current = false;
        start.current = { x: e.clientX, y: e.clientY, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s) return;
        if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10) return;
        s.moved = suppressClick.current = true;
        float(e.clientX, e.clientY, !drag.over(value, rest, e.clientX, e.clientY));
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s?.moved) return;
        float(0, 0, false);
        drag.drop(value, rest, e.clientX, e.clientY);
      }}
      onPointerCancel={() => {
        if (start.current?.moved) {
          float(0, 0, false);
          drag.cancel();
        }
        start.current = null;
      }}
      onClick={() => {
        if (!suppressClick.current) onTap();
        suppressClick.current = false;
      }}
    >
      <ValueIcon value={value} rest={rest} />
      <div ref={floating} class="floating" hidden>
        <ValueIcon value={value} rest={rest} />
      </div>
    </button>
  );
}
