import type { Barline, Note } from '../model/types';
import { moveTarget, type Frame } from '../notation/edit';
import { autoRests } from '../notation/rests';
import { DEFAULT_SCALE, densityOf, GRIP, headCenter, HEIGHT, maxScale, Metrics, MIDDLE_LINE, minScale, pitchAt, STEP, yOf } from '../render/metrics';
import { staffSvg } from '../render/staffSvg';
import { clamp } from '../notation/grid';

export interface StaffContent extends Frame {
  notes: readonly Note[];
  barlines: Record<number, Barline>;
  bars: number;
  selected: Note | null;
}

/** Stelle im Notensystem, die berührt wurde. */
export interface StaffPoint {
  x: number;
  y: number;
  t: number;
  d: number;
  metrics: Metrics;
}

interface Callbacks {
  onTap(p: StaffPoint): void;
  /** Note wurde verschoben; t und d sind noch nicht eingerastet. */
  onMove(note: Note, t: number, d: number): void;
}

type Gesture =
  | { kind: 'press' | 'pan'; x: number; y: number; left: number; lastX: number; lastTime: number; speed: number }
  | { kind: 'move'; x: number; y: number; note: Note; started: boolean; t: number; d: number }
  | { kind: 'pinch'; distance: number; scale: number; t: number }
  | { kind: 'done' };

const SLOP = 8;

/**
 * Notensystem mit eigener Bewegung: seitlich blättern, mit zwei Fingern zoomen, markierte
 * Noten ziehen. Gezeichnet wird höchstens einmal pro Bild und nur der sichtbare Ausschnitt.
 */
export class StaffView {
  private readonly svg: SVGSVGElement;
  private readonly layer: SVGGElement;
  private readonly grip: HTMLElement;
  private content!: StaffContent;
  private metrics!: Metrics;
  private density = 0;
  private scale = DEFAULT_SCALE;
  private left = 0;
  private width = 0;
  private drawn: { from: number; to: number } | null = null;
  private frame = 0;
  private glide = 0;
  private ghost: Note | null = null;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private gesture: Gesture = { kind: 'done' };
  private readonly resize: ResizeObserver;

  constructor(
    private readonly host: HTMLElement,
    private readonly callbacks: Callbacks,
  ) {
    host.innerHTML = `<svg height="${HEIGHT}" width="100%" aria-hidden="true"><g></g></svg><div class="grip" style="width:${2 * GRIP}px;height:${2 * GRIP}px" hidden></div>`;
    this.svg = host.firstElementChild as SVGSVGElement;
    this.layer = this.svg.firstElementChild as SVGGElement;
    this.grip = host.lastElementChild as HTMLElement;
    host.addEventListener('pointerdown', this.down);
    host.addEventListener('pointermove', this.move);
    host.addEventListener('pointerup', this.up);
    host.addEventListener('pointercancel', this.cancel);
    // Seitliches Blättern und Zoomen sollen nicht nebenbei die Seite scrollen.
    host.addEventListener('touchmove', this.blockScroll, { passive: false });
    this.resize = new ResizeObserver(() => {
      this.width = host.clientWidth;
      if (this.content) this.layout();
    });
    this.resize.observe(host);
    this.width = host.clientWidth;
  }

  destroy() {
    this.resize.disconnect();
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.glide);
  }

  update(content: StaffContent) {
    this.content = content;
    this.density = densityOf(content.notes, autoRests(content.notes, content.meter, content.pickup));
    this.layout();
  }

  /** Vorschau aus der Palette. `place` rastet ein, null = nicht über dem System. */
  preview(clientX: number, clientY: number, place: (t: number, d: number) => Note | null): Note | null {
    const box = this.host.getBoundingClientRect();
    const inside = clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
    const p = inside ? this.point(clientX, clientY) : null;
    this.ghost = p && place(p.t, p.d);
    this.redraw();
    return this.ghost;
  }

  clearPreview() {
    this.ghost = null;
    this.redraw();
  }

  private layout() {
    const { meter, pickup, bars } = this.content;
    this.scale = clamp(this.scale, minScale(this.width, meter, this.density), maxScale);
    this.metrics = new Metrics(this.scale, meter, pickup, bars, this.density);
    this.left = clamp(this.left, 0, Math.max(0, this.metrics.width - this.width));
    this.redraw();
  }

  private redraw() {
    this.drawn = null;
    this.schedule();
  }

  private schedule() {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  private draw() {
    const m = this.metrics;
    const from = m.barAt(this.left);
    const to = m.barAt(this.left + this.width) + 1;
    if (!this.drawn || from < this.drawn.from || to > this.drawn.to) {
      this.drawn = { from: Math.max(0, from - 1), to: Math.min(m.bars, to + 1) };
      const { notes, selected, ...rest } = this.content;
      const g = this.gesture;
      const moved = g.kind === 'move' && g.started ? moveTarget(g.note, g.t, g.d, this.content) : null;
      this.layer.innerHTML = staffSvg({
        ...rest,
        notes: moved && g.kind === 'move' ? [...notes.filter((n) => n !== g.note), moved] : notes,
        selected: moved ?? selected,
        ghost: this.ghost,
        metrics: m,
        fromBar: this.drawn.from,
        toBar: this.drawn.to,
      });
    }
    this.layer.setAttribute('transform', `translate(${-this.left} 0)`);
    const { selected } = this.content;
    this.grip.hidden = !selected;
    if (selected) {
      const x = headCenter(m, selected.t) - this.left - GRIP;
      const y = yOf(selected.r ? MIDDLE_LINE : selected.d) - GRIP;
      this.grip.style.transform = `translate(${x}px, ${y}px)`;
    }
  }

  private point(clientX: number, clientY: number): StaffPoint {
    const box = this.host.getBoundingClientRect();
    const x = clientX - box.left + this.left;
    const y = clientY - box.top;
    return { x, y, t: this.metrics.tickAt(x), d: pitchAt(y), metrics: this.metrics };
  }

  private readonly down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button) return;
    cancelAnimationFrame(this.glide);
    if (e.isPrimary) this.pointers.clear();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.host.setPointerCapture(e.pointerId);
    if (this.pointers.size === 2) {
      const { distance, middle } = this.fingers();
      this.gesture = { kind: 'pinch', distance, scale: this.scale, t: this.metrics.tickAt(this.left + middle) };
      this.redraw();
      return;
    }
    if (this.pointers.size > 2) return;
    const { selected } = this.content;
    this.gesture = selected && e.target === this.grip
      ? { kind: 'move', x: e.clientX, y: e.clientY, note: selected, started: false, t: selected.t, d: selected.d }
      : { kind: 'press', x: e.clientX, y: e.clientY, left: this.left, lastX: e.clientX, lastTime: e.timeStamp, speed: 0 };
  };

  private readonly move = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = this.gesture;
    if (g.kind === 'pinch') {
      if (this.pointers.size < 2) return;
      const { distance, middle } = this.fingers();
      this.scale = (g.scale * distance) / g.distance;
      this.layout();
      this.left = clamp(headCenter(this.metrics, g.t) - middle, 0, Math.max(0, this.metrics.width - this.width));
    } else if (g.kind === 'move') {
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      if (!g.started && Math.hypot(dx, dy) < SLOP) return;
      g.started = true;
      const m = this.metrics;
      g.t = m.tickAt(headCenter(m, g.note.t) + dx);
      g.d = g.note.d - Math.round(dy / STEP);
      this.redraw();
    } else if (g.kind === 'press' || g.kind === 'pan') {
      if (g.kind === 'press') {
        const dx = Math.abs(e.clientX - g.x);
        const dy = Math.abs(e.clientY - g.y);
        if (Math.max(dx, dy) < SLOP) return;
        if (dy > dx) {
          this.gesture = { kind: 'done' }; // senkrecht: das Scrollen übernimmt die Seite
          return;
        }
        g.kind = 'pan';
      }
      const dt = Math.max(1, e.timeStamp - g.lastTime);
      g.speed = 0.7 * ((e.clientX - g.lastX) / dt) + 0.3 * g.speed;
      g.lastX = e.clientX;
      g.lastTime = e.timeStamp;
      this.scrollTo(g.left - (e.clientX - g.x));
    }
  };

  private readonly up = (e: PointerEvent) => {
    const g = this.gesture;
    if (!this.release(e)) return;
    if (g.kind === 'press' || (g.kind === 'move' && !g.started)) this.callbacks.onTap(this.point(e.clientX, e.clientY));
    else if (g.kind === 'move') {
      this.callbacks.onMove(g.note, g.t, g.d);
      this.redraw();
    } else if (g.kind === 'pan' && e.timeStamp - g.lastTime < 60) this.coast(g.speed);
  };

  private readonly cancel = (e: PointerEvent) => {
    if (this.release(e)) this.redraw();
  };

  /** true, wenn damit der letzte Finger weg ist */
  private release(e: PointerEvent): boolean {
    if (!this.pointers.delete(e.pointerId) || this.pointers.size) {
      this.gesture = { kind: 'done' };
      return false;
    }
    this.gesture = { kind: 'done' };
    return true;
  }

  private readonly blockScroll = (e: TouchEvent) => {
    if (e.cancelable && (e.touches.length > 1 || this.gesture.kind === 'pan')) e.preventDefault();
  };

  private fingers() {
    const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    return {
      distance: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)),
      middle: (a.x + b.x) / 2 - this.host.getBoundingClientRect().left,
    };
  }

  private scrollTo(left: number) {
    this.left = clamp(left, 0, Math.max(0, this.metrics.width - this.width));
    this.schedule();
  }

  /** Nachrollen nach dem Wischen, Geschwindigkeit in Pixel pro Millisekunde. */
  private coast(speed: number) {
    let last = performance.now();
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      speed *= Math.exp(-dt / 300);
      this.scrollTo(this.left - speed * dt);
      if (Math.abs(speed) > 0.03) this.glide = requestAnimationFrame(step);
    };
    if (Math.abs(speed) > 0.1) this.glide = requestAnimationFrame(step);
  }
}
