// Looking at the table: pan, pinch, wheel, zoom buttons and arrow keys. Owns the pointer events on
// the stage and one transform on the world inside it; React owns everything on the table.
import { prefersReducedMotion } from "../lib/motion";
import type { Box } from "./pack";

export interface View {
  x: number;
  y: number;
  z: number;
}

const Z_MAX = 2.2;
/** A press that moves less than this is still a click. */
const SLOP = 7;

const easeOut = (p: number) => 1 - Math.pow(1 - p, 4);
const easeInOut = (p: number) => (p < 0.5 ? 8 * p ** 4 : 1 - Math.pow(-2 * p + 2, 4) / 2);

export class Camera {
  view: View = { x: 0, y: 0, z: 0.5 };
  private w = 0;
  private h = 0;
  private area: Box = { x0: 0, y0: 0, x1: 1, y1: 1 };
  private raf = 0;
  private idle = 0;
  private readonly off: (() => void)[] = [];

  constructor(private readonly stage: HTMLElement, private readonly world: HTMLElement, private readonly onView: (v: View) => void) {
    this.measure();
    this.listen();
  }

  get wide(): boolean {
    return this.w > this.h;
  }

  /** Reads the stage's size; true when it changed. */
  measure(): boolean {
    const { clientWidth: w, clientHeight: h } = this.stage;
    if (!w || !h || (w === this.w && h === this.h)) return false;
    this.w = w;
    this.h = h;
    return true;
  }

  setArea(box: Box) {
    this.area = box;
  }

  /** The view that shows a box. */
  fit(b: Box, margin = 1.06): View {
    const z = Math.min(this.w / ((b.x1 - b.x0) * margin), this.h / ((b.y1 - b.y0) * margin));
    return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: Math.min(1.1, Math.max(this.zMin(), z)) };
  }

  /** The opening view of the whole table: close enough to read the covers in the middle. */
  opening(): View {
    return { x: 0, y: this.wide ? -60 : 20, z: Math.max(this.zMin(), this.w / this.span()) };
  }

  private span(): number {
    return this.wide ? 1900 : 900;
  }

  private zMin(): number {
    const b = this.area;
    return Math.min(this.w / (b.x1 - b.x0 + 80), this.h / (b.y1 - b.y0 + 80), 0.4);
  }

  /** Keeps the table under the window: some floor shows at the edge, never only floor. */
  private keep(v: View): View {
    const b = this.area;
    const slack = 0.68;
    const mx = (b.x0 + b.x1) / 2;
    const my = (b.y0 + b.y1) / 2;
    const ax = Math.max(0, (b.x1 - b.x0) / 2 - (this.w / 2 / v.z) * slack);
    const ay = Math.max(0, (b.y1 - b.y0) / 2 - (this.h / 2 / v.z) * slack);
    return { x: Math.min(mx + ax, Math.max(mx - ax, v.x)), y: Math.min(my + ay, Math.max(my - ay, v.y)), z: v.z };
  }

  private set(v: View) {
    this.view = v;
    this.world.style.transform = `translate(${(this.w / 2 - v.x * v.z).toFixed(2)}px, ${(this.h / 2 - v.y * v.z).toFixed(2)}px) scale(${v.z.toFixed(4)})`;
    // Only promoted while it moves, so covers are redrawn sharp at the new size once it stops.
    this.world.classList.add("is-moving");
    window.clearTimeout(this.idle);
    this.idle = window.setTimeout(() => this.world.classList.remove("is-moving"), 220);
    this.onView(v);
  }

  jump(v: View) {
    cancelAnimationFrame(this.raf);
    this.set(this.keep(v));
  }

  fly(to: View, ms = 700, ease = easeOut) {
    cancelAnimationFrame(this.raf);
    const end = this.keep(to);
    if (prefersReducedMotion() || document.hidden || ms <= 0) {
      this.set(end);
      return;
    }
    const from = { ...this.view };
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / ms));
      const e = ease(p);
      const z = from.z * Math.pow(end.z / from.z, e);
      // Moves across the table in step with the zoom, so the target grows from where it is seen.
      const k = Math.abs(end.z - from.z) < 1e-4 ? e : (1 / z - 1 / from.z) / (1 / end.z - 1 / from.z);
      this.set({ x: from.x + (end.x - from.x) * k, y: from.y + (end.y - from.y) * k, z });
      if (p < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  sweep(to: View, ms = 1050) {
    this.fly(to, ms, easeInOut);
  }

  /** Zooms about a point of the stage (its middle by default). */
  zoomAt(z: number, px = this.w / 2, py = this.h / 2, ms = 0) {
    const next = Math.max(this.zMin(), Math.min(Z_MAX, z));
    const b = this.area;
    const v = this.view;
    const whole = next <= this.zMin() * 1.12;
    const to = whole
      ? { z: next, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }
      : { z: next, x: v.x + (px - this.w / 2) / v.z - (px - this.w / 2) / next, y: v.y + (py - this.h / 2) / v.z - (py - this.h / 2) / next };
    if (ms) this.fly(to, ms);
    else this.set(this.keep(to));
  }

  zoomBy(factor: number) {
    this.zoomAt(this.view.z * factor, undefined, undefined, 380);
  }

  private on<K extends keyof HTMLElementEventMap>(target: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions) {
    target.addEventListener(type, fn as EventListener, opts);
    this.off.push(() => target.removeEventListener(type, fn as EventListener, opts));
  }

  private listen() {
    const { stage } = this;
    const fingers = new Map<number, [number, number]>();
    let dragged = false;
    let press: [number, number] = [0, 0];
    let speed: [number, number] = [0, 0];
    let last = 0;
    let pinch: { d: number; x: number; y: number } | null = null;

    this.on(stage, "dragstart", (e) => e.preventDefault());
    this.on(stage, "pointerdown", (e) => {
      if (e.button) return;
      cancelAnimationFrame(this.raf);
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size === 1) {
        dragged = false;
        speed = [0, 0];
        last = performance.now();
        press = [e.clientX, e.clientY];
      } else {
        dragged = true;
        pinch = null;
      }
    });
    this.on(window, "pointermove", (e) => {
      const p = fingers.get(e.pointerId);
      if (!p) return;
      if (fingers.size === 1) {
        if (!dragged) {
          if (Math.hypot(e.clientX - press[0], e.clientY - press[1]) < SLOP) return;
          dragged = true;
          stage.classList.add("is-dragging");
          try {
            stage.setPointerCapture(e.pointerId);
          } catch {
            // The pointer has already gone.
          }
        }
        const dx = e.clientX - p[0];
        const dy = e.clientY - p[1];
        const now = performance.now();
        const dt = Math.max(1, now - last);
        last = now;
        speed = [speed[0] * 0.6 + (dx / dt) * 0.4, speed[1] * 0.6 + (dy / dt) * 0.4];
        this.set(this.keep({ x: this.view.x - dx / this.view.z, y: this.view.y - dy / this.view.z, z: this.view.z }));
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        return;
      }
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      const [a, b] = [...fingers.values()];
      const r = stage.getBoundingClientRect();
      const now = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top };
      if (pinch) {
        this.view = { ...this.view, x: this.view.x - (now.x - pinch.x) / this.view.z, y: this.view.y - (now.y - pinch.y) / this.view.z };
        this.zoomAt((this.view.z * now.d) / pinch.d, now.x, now.y);
      }
      pinch = now;
    });
    const release = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      pinch = null;
      if (fingers.size) return;
      stage.classList.remove("is-dragging");
      if (e.type !== "pointerup" || !dragged || performance.now() - last > 70 || Math.hypot(...speed) < 0.12 || prefersReducedMotion()) return;
      // Let go in motion: it slides on and slows.
      let t0 = performance.now();
      const glide = (now: number) => {
        const dt = Math.max(0, Math.min(40, now - t0));
        t0 = now;
        this.set(this.keep({ x: this.view.x - (speed[0] * dt) / this.view.z, y: this.view.y - (speed[1] * dt) / this.view.z, z: this.view.z }));
        const drag = Math.pow(0.9955, dt);
        speed = [speed[0] * drag, speed[1] * drag];
        if (Math.hypot(...speed) > 0.015 && !document.hidden) this.raf = requestAnimationFrame(glide);
      };
      this.raf = requestAnimationFrame(glide);
    };
    this.on(window, "pointerup", release);
    this.on(window, "pointercancel", release);

    // The end of a drag is not a press on the book under it; a press on bare table zooms.
    this.on(
      stage,
      "click",
      (e) => {
        if (dragged) {
          e.preventDefault();
          e.stopPropagation();
          dragged = false;
          return;
        }
        if ((e.target as Element).closest("a")) return;
        const r = stage.getBoundingClientRect();
        const near = this.w / this.span();
        const z = this.view.z;
        this.zoomAt(z < near * 0.95 ? near : z < near * 1.7 ? near * 2 : near * 0.62, e.clientX - r.left, e.clientY - r.top, 480);
      },
      { capture: true },
    );
    this.on(
      stage,
      "wheel",
      (e) => {
        e.preventDefault();
        cancelAnimationFrame(this.raf);
        const r = stage.getBoundingClientRect();
        if (e.ctrlKey || e.metaKey) {
          this.zoomAt(this.view.z * Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
          return;
        }
        const unit = (e.deltaMode ? 30 : 1) / this.view.z;
        const dx = e.shiftKey ? e.deltaY : e.deltaX;
        const dy = e.shiftKey ? 0 : e.deltaY;
        this.set(this.keep({ x: this.view.x + dx * unit, y: this.view.y + dy * unit, z: this.view.z }));
      },
      { passive: false },
    );
    // Focusing a book off to the side must not scroll the stage itself.
    this.on(stage, "scroll", () => {
      stage.scrollTop = 0;
      stage.scrollLeft = 0;
    });
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.idle);
    for (const f of this.off) f();
  }
}
