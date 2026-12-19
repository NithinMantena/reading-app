// Runs a 3D scene in a page: makes the canvas, keeps it the right size, draws frames only while
// the scene is on screen, and tidies up afterwards. The scene itself is a pure function of time
// (`update(t)`), so a single still frame is always possible: for readers who prefer no motion,
// and for seeking to a moment.
import { PerspectiveCamera, Scene, WebGLRenderer } from "three";

export interface Show {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Puts everything where it is at scene time `t`, in seconds. */
  update(t: number): void;
  /** Called when the picture's shape changes (width over height). */
  frame?(aspect: number): void;
  dispose(): void;
}

export interface StageOptions {
  /** Draw one frame and stop. */
  still?: boolean;
  /** Scene time at the first frame. */
  startAt?: number;
}

export interface Stage {
  /** Jumps to a moment and holds it. */
  seek(t: number): void;
  dispose(): void;
}

/** The most pixels drawn per frame; past this the picture is drawn smaller and scaled up. */
const MAX_PIXELS = 2_400_000;
const MAX_STEP = 0.1;
const MIN_FRAME_MS = 15;

/** Starts `make`'s scene inside `host`. Returns null when the browser cannot draw 3D. */
export function mountStage(host: HTMLElement, make: () => Show, opts: StageOptions = {}): Stage | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: "default", failIfMajorPerformanceCaveat: false });
  } catch {
    return null;
  }
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "display:block;width:100%;height:100%";
  host.appendChild(canvas);

  let show: Show;
  try {
    show = make();
  } catch (err) {
    renderer.dispose();
    canvas.remove();
    throw err;
  }

  let alive = true;
  let held = Boolean(opts.still);
  let inView = true;
  let lost = false;
  let t = opts.startAt ?? 0;
  let raf = 0;
  let last = 0;

  const draw = () => {
    if (!alive || lost) return;
    show.update(t);
    renderer.render(show.scene, show.camera);
  };

  const fit = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    let ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (w * h * ratio * ratio > MAX_PIXELS) ratio = Math.sqrt(MAX_PIXELS / (w * h));
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    show.camera.aspect = w / h;
    show.frame?.(w / h);
    show.camera.updateProjectionMatrix();
    draw();
  };

  const tick = (now: number) => {
    raf = 0;
    if (!alive || held || !inView || lost) return;
    raf = requestAnimationFrame(tick);
    // Screens faster than 60 a second gain nothing here.
    if (last && now - last < MIN_FRAME_MS) return;
    if (last) t += Math.min((now - last) / 1000, MAX_STEP);
    last = now;
    draw();
  };

  const wake = () => {
    if (!alive || held || !inView || lost || raf) return;
    last = 0;
    raf = requestAnimationFrame(tick);
  };

  const sizes = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
  sizes?.observe(host);
  let watch: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    watch = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1].isIntersecting;
      wake();
    });
    watch.observe(host);
  }
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
  };
  const onRestored = () => {
    lost = false;
    fit();
    wake();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  fit();
  wake();

  return {
    seek(at: number) {
      held = true;
      t = at;
      draw();
    },
    dispose() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      sizes?.disconnect();
      watch?.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      show.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
