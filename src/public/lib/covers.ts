// Where a cover image comes from, and whether what arrived is really a cover.
//
// Open Library is slow to serve covers (often a second or more, through redirects to a different
// archive.org host per image), so the build copies the covers in the public payload into the site
// itself (scripts/coverMirror.ts). The list of copies is baked into the bundle as
// __NN_COVER_MIRROR__; anything not copied (a book added since the last deploy) loads from Open
// Library as before. Pure helpers here are covered by tests/public-covers.test.ts and are also
// used by the build step, so nothing at module level may touch the DOM.
import { coverAt, type CoverSize } from "./books";

/** Covers copied into the site at build time: a cover key (see olCoverKey) → the sizes held, e.g. "SML". */
export interface CoverMirror {
  /** Folder under the site's base path. */
  dir: string;
  have: Record<string, string>;
}

declare const __NN_COVER_MIRROR__: CoverMirror | null | undefined;

const BUILT_MIRROR: CoverMirror | null = typeof __NN_COVER_MIRROR__ === "undefined" ? null : __NN_COVER_MIRROR__;

function siteBase(): string {
  const env = (import.meta as { env?: { BASE_URL?: string } }).env;
  return env?.BASE_URL ?? "/";
}

const OL_COVER = /^https?:\/\/covers\.openlibrary\.org\/b\/(id|isbn|olid|lccn|oclc)\/([A-Za-z0-9_-]{1,40})-[SML]\.jpe?g(?:\?.*)?$/i;

/** "id-7839953" for an Open Library cover link; null for any other address. */
export function olCoverKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = OL_COVER.exec(url.trim());
  return m ? `${m[1].toLowerCase()}-${m[2]}` : null;
}

/** File name of a copied cover inside the mirror folder. */
export function mirrorFileName(key: string, size: CoverSize): string {
  return `${key}-${size}.jpg`;
}

const GOOGLE_COVER = /^https?:\/\/books\.google(?:usercontent)?\.com\/books\/(?:publisher\/)?content\?/i;

/**
 * The address to ask the cover's host for, in the size wanted.
 *
 * Open Library: a cover looked up by ISBN (or another identifier) that does not exist comes back as
 * a 1×1 image unless `default=false` is set, which makes it a clean 404. Covers by id always exist,
 * so their links are left alone (and stay cache-identical).
 *
 * Google Books: links are saved at zoom=1, a 128-pixel thumbnail that a large cover blows up and
 * blurs; the large size asks for zoom=2 (about 300 pixels wide, like Open Library's large size).
 */
export function remoteCover(url: string | null | undefined, size: CoverSize): string | null {
  const at = coverAt(url, size);
  if (!at) return null;
  if (GOOGLE_COVER.test(at)) return size === "L" ? at.replace(/([?&])zoom=1(?=&|$)/, "$1zoom=2") : at;
  const key = olCoverKey(at);
  if (!key || key.startsWith("id-") || /[?&]default=/.test(at)) return at;
  return `${at}${at.includes("?") ? "&" : "?"}default=false`;
}

/** The site's own copy of a cover in this size, if the build made one. */
export function mirroredCover(url: string | null | undefined, size: CoverSize, mirror: CoverMirror | null = BUILT_MIRROR, base: string = siteBase()): string | null {
  if (!mirror) return null;
  const key = olCoverKey(url);
  if (!key || !mirror.have[key]?.includes(size)) return null;
  return `${base}${mirror.dir}${mirrorFileName(key, size)}`;
}

/** Best address for a cover: the site's own copy when there is one, otherwise the original. */
export function coverSrc(url: string | null | undefined, size: CoverSize, mirror: CoverMirror | null = BUILT_MIRROR, base: string = siteBase()): string | null {
  return mirroredCover(url, size, mirror, base) ?? remoteCover(url, size);
}

/**
 * A small rendition whose pixels the browser may read (for colour sampling): the site's own copy,
 * or Open Library's, which allows cross-origin reads. Null for hosts that don't (Google Books),
 * so no request is made only to be refused.
 */
export function sampleSrc(url: string | null | undefined, mirror: CoverMirror | null = BUILT_MIRROR, base: string = siteBase()): string | null {
  if (!url) return null;
  const own = mirroredCover(url, "S", mirror, base) ?? mirroredCover(url, "M", mirror, base);
  if (own) return own;
  return olCoverKey(url) ? remoteCover(url, "S") : null;
}

/** Whether an image address is on this site, so its pixels can be read without asking. */
export function isSameOrigin(src: string): boolean {
  if (typeof location === "undefined") return false;
  try {
    return new URL(src, location.href).origin === location.origin;
  } catch {
    return false;
  }
}

/**
 * True when a cover is essentially one flat colour: a blank scan, or a library binding
 * photographed without its jacket (plain cloth with the title only on the spine). Nearly every
 * pixel sits close to the image's median colour; real covers, even minimal ones, carry type or
 * artwork over a good share of the face. Transparent pixels are ignored.
 */
export function isPlainPixels(pixels: ArrayLike<number>, share = 0.965, distance = 40): boolean {
  const r: number[] = [];
  const g: number[] = [];
  const b: number[] = [];
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    r.push(pixels[i]);
    g.push(pixels[i + 1]);
    b.push(pixels[i + 2]);
  }
  const n = r.length;
  if (n === 0) return false;
  const median = (v: number[]) => v.slice().sort((x, y) => x - y)[n >> 1];
  const mr = median(r);
  const mg = median(g);
  const mb = median(b);
  const limit = distance * distance;
  let near = 0;
  for (let i = 0; i < n; i++) {
    const dr = r[i] - mr;
    const dg = g[i] - mg;
    const db = b[i] - mb;
    if (dr * dr + dg * dg + db * db <= limit) near++;
  }
  return near / n >= share;
}

const SAMPLE_W = 32;
const SAMPLE_H = 48;

let sampler: CanvasRenderingContext2D | null | undefined;

/** Pixels of an image scaled down for checking. Null when the browser won't allow reading it. */
function pixelsOf(img: HTMLImageElement): Uint8ClampedArray | null {
  try {
    if (sampler === undefined) {
      const canvas = document.createElement("canvas");
      canvas.width = SAMPLE_W;
      canvas.height = SAMPLE_H;
      sampler = canvas.getContext("2d", { willReadFrequently: true });
    }
    const ctx = sampler;
    if (!ctx) return null;
    ctx.clearRect(0, 0, SAMPLE_W, SAMPLE_H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, SAMPLE_W, SAMPLE_H);
    return ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
  } catch {
    // A cross-origin image without CORS headers taints the canvas.
    return null;
  }
}

/** Checks a loaded image straight away. Null when its pixels can't be read (another site's image). */
export function imageLooksPlain(img: HTMLImageElement): boolean | null {
  if (img.naturalWidth < 8 || !isSameOrigin(img.currentSrc || img.src)) return null;
  const px = pixelsOf(img);
  return px ? isPlainPixels(px) : null;
}

const plainChecks = new Map<string, Promise<boolean>>();

/**
 * Checks a cover by fetching a small readable copy (see sampleSrc). Resolves false whenever the
 * image can't be read, so a cover is only ever swapped for the designed one on clear evidence.
 */
export function coverLooksPlain(url: string | null | undefined): Promise<boolean> {
  const src = typeof document === "undefined" ? null : sampleSrc(url);
  if (!src) return Promise.resolve(false);
  const known = plainChecks.get(src);
  if (known) return known;
  const job = new Promise<boolean>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    const timer = window.setTimeout(() => resolve(false), 6000);
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    img.onload = () => {
      window.clearTimeout(timer);
      if (img.naturalWidth < 8) return resolve(false);
      const px = pixelsOf(img);
      resolve(px ? isPlainPixels(px) : false);
    };
    img.src = src;
  });
  plainChecks.set(src, job);
  return job;
}

/** The nearest ancestor that scrolls sideways (a row of covers you swipe through), if any. */
function sidewaysScroller(el: Element): Element | null {
  let node = el.parentElement;
  for (let depth = 0; node && depth < 8; depth++, node = node.parentElement) {
    const x = getComputedStyle(node).overflowX;
    if (x === "auto" || x === "scroll") return node;
  }
  return null;
}

const nearWatchers = new Map<Element, Set<() => void>>();
let nearObserver: IntersectionObserver | null = null;

/**
 * Calls `onNear` once the sideways-scrolling row holding `el` comes within reach of the viewport.
 * Native lazy loading only counts an image that is inside the visible part of such a row, so the
 * covers further along stay blank until they are swiped into view; the row's covers are instead
 * loaded together as the row approaches. Returns a cleanup function; does nothing (and never
 * calls back) when `el` is not in such a row.
 */
export function whenScrollerNear(el: Element, onNear: () => void): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};
  const row = sidewaysScroller(el);
  if (!row) return () => {};
  if (!nearObserver) {
    nearObserver = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const subs = nearWatchers.get(e.target);
          nearWatchers.delete(e.target);
          nearObserver?.unobserve(e.target);
          subs?.forEach((fn) => fn());
        }
      },
      { rootMargin: "900px 0px" },
    );
  }
  let subs = nearWatchers.get(row);
  if (!subs) {
    subs = new Set();
    nearWatchers.set(row, subs);
    nearObserver.observe(row);
  }
  subs.add(onNear);
  return () => {
    const current = nearWatchers.get(row);
    if (!current) return;
    current.delete(onNear);
    if (!current.size) {
      nearWatchers.delete(row);
      nearObserver?.unobserve(row);
    }
  };
}
