// Colour helpers: a palette for each book, sampled from its cover when the browser allows it and
// derived from the title otherwise. The pure parts are covered by tests/public-color.test.ts.
import { coverAt } from "./books";
import { sampleSrc } from "./covers";

export interface Palette {
  /** Hue, 0–359. */
  h: number;
  /** Saturation, 0–100. */
  s: number;
}

/** FNV-1a, 32-bit. Stable across sessions so a title always gets the same colour. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Hues that sit well on warm paper: terracotta, ochre, olive, sage, teal, sky, slate blue, plum, rose. */
const SEED_HUES = [14, 28, 42, 78, 128, 168, 198, 218, 268, 338] as const;

export function paletteFromSeed(seed: string): Palette {
  const n = hashString(seed.trim().toLowerCase());
  return { h: SEED_HUES[n % SEED_HUES.length], s: 34 + ((n >>> 8) % 16) };
}

export function rgbToHsl(r: number, g: number, b: number): [h: number, s: number, l: number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, Math.min(100, s * 100), l * 100];
}

/**
 * The dominant colourful hue in RGBA pixel data. Pixels vote by how saturated and mid-toned they
 * are, so white margins and black type do not drown out the artwork. Null for a grey image.
 */
export function dominantPalette(pixels: ArrayLike<number>): Palette | null {
  const BINS = 24;
  const weight = new Array<number>(BINS).fill(0);
  const hueX = new Array<number>(BINS).fill(0);
  const hueY = new Array<number>(BINS).fill(0);
  const sat = new Array<number>(BINS).fill(0);
  let total = 0;
  let count = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    count++;
    const [h, s, l] = rgbToHsl(pixels[i], pixels[i + 1], pixels[i + 2]);
    const w = (s / 100) * (1 - Math.abs(l - 50) / 50);
    if (w < 0.08) continue;
    const bin = Math.min(BINS - 1, Math.floor((h / 360) * BINS));
    const rad = (h * Math.PI) / 180;
    weight[bin] += w;
    hueX[bin] += Math.cos(rad) * w;
    hueY[bin] += Math.sin(rad) * w;
    sat[bin] += s * w;
    total += w;
  }
  if (count === 0 || total / count < 0.03) return null;
  let best = 0;
  for (let b = 1; b < BINS; b++) if (weight[b] > weight[best]) best = b;
  if (weight[best] === 0) return null;
  const h = ((Math.atan2(hueY[best], hueX[best]) * 180) / Math.PI + 360) % 360;
  const s = sat[best] / weight[best];
  return { h: Math.round(h) % 360, s: Math.round(Math.max(24, Math.min(62, s))) };
}

/** CSS custom properties for a palette; everything stays light enough for dark ink on top. */
export function paletteVars(p: Palette): Record<string, string> {
  return { "--tone-h": String(p.h), "--tone-s": `${p.s}%` };
}

/** HSL (degrees, percent, percent) to 8-bit RGB. */
export function hslToRgb(h: number, s: number, l: number): [r: number, g: number, b: number] {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r, g, b] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  const m = ln - c / 2;
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

/** WCAG relative luminance of an 8-bit RGB colour. */
export function luminance(r: number, g: number, b: number): number {
  const lin = (v: number) => {
    const n = v / 255;
    return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: number, b: number): number {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * A book's "colour world": the tinted ground its band or card sits on. Hue and saturation come
 * from the palette (cover or title); lightness is solved so the lightest text colour the site sets
 * on a tint (the accent, #a4432a) keeps WCAG AA contrast. Everything darker passes with it.
 */
export interface World {
  h: number;
  s: number;
  l: number;
}

const WORLD_TEXT = luminance(0xa4, 0x43, 0x2a);
/**
 * A deeper ground is possible where the scope also darkens its text: the accent becomes the deep
 * accent (#7f3220) and the greys drop to #4f453c (see ".nn-deep" in bands.css). The lightest of
 * those is what the ground is solved against.
 */
const WORLD_TEXT_DEEP = Math.max(luminance(0x7f, 0x32, 0x20), luminance(0x4f, 0x45, 0x3c));
/** The motif a world wears, picked by the slug: dots, hatching, rings, grid, waves. */
export const WORLD_MOTIFS = 5;

export interface WorldOptions {
  /** Which text the ground must carry: the normal accent, or the darker set of a "deep" scope. */
  ink?: "accent" | "deep";
  /** Extra saturation, for the grounds that are meant to read as the richest on the page. */
  rich?: number;
}

/** No yellow on this site: a yellow hue leans to amber or to olive instead. */
function offYellow(h: number): number {
  return h > 40 && h < 72 ? (h < 56 ? 36 : 76) : h;
}
function isYellow(h: number): boolean {
  return h > 40 && h < 72;
}

/** Lightness solved so the scope's lightest text keeps WCAG AA on the ground, with a margin. */
function solveWorld(h: number, s: number, base: number, ink: "accent" | "deep"): World {
  const text = ink === "deep" ? WORLD_TEXT_DEEP : WORLD_TEXT;
  let l = Math.max(ink === "deep" ? 74 : 80, Math.min(95, base));
  while (l < 96 && contrastRatio(luminance(...hslToRgb(h, s, l)), text) < 4.6) l += 0.5;
  return { h, s, l };
}

function worldSaturation(p: Palette, h: number, opts: WorldOptions): number {
  let s = Math.max(22, Math.min(50, p.s));
  // Covers that were yellow calm down as well as shifting.
  if (isYellow(h)) s = Math.min(s, 40);
  return Math.min(60, s + (opts.rich ?? 0));
}

function seededHue(p: Palette, seed: string): number {
  return (((p.h + (seed ? (hashString(seed) % 13) - 6 : 0)) % 360) + 360) % 360;
}

/**
 * @param seed  Usually the slug: nudges the hue a few degrees so two books that share a palette
 *              still differ, and stays the same on every visit.
 * @param base  The lightness to start from; deeper for a full band, lighter for a card.
 */
export function bookWorld(p: Palette, seed = "", base = 88, opts: WorldOptions = {}): World {
  const raw = seededHue(p, seed);
  return solveWorld(offYellow(raw), worldSaturation(p, raw, opts), base, opts.ink ?? "accent");
}

/** The shortest way round the wheel between two hues, 0 to 180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/**
 * The grounds of the home page's fixed bands. One source for the stylesheet (the Tint wrapper
 * hands them over as custom properties) and for the cards that have to keep clear of them.
 * `ink` says which text set the band carries; tests hold every one of them to WCAG AA.
 */
export const BANDS = {
  reviews: { h: 14, s: 66, l: 89.5, ink: "accent" },
  year: { h: 100, s: 26, l: 86.5, ink: "accent" },
  alltime: { h: 222, s: 40, l: 84, ink: "deep" },
} as const satisfies Record<string, World & { ink: "accent" | "deep" }>;

/** A hue family to keep out of: everything within `within` degrees of `h`. */
export interface HueFamily {
  h: number;
  within: number;
}
/** How far apart the hues of cards on one band are kept. */
export const HUE_APART = 32;
/**
 * What a card on the all-time band keeps clear of: every green (the sage year band sits directly
 * above, and green runs wide, from olive to mint) and the band's own slate blue.
 */
export const ALLTIME_AVOID: readonly HueFamily[] = [
  { h: BANDS.year.h, within: 58 },
  { h: BANDS.alltime.h, within: 30 },
];

/** The hue nearest to `from` that is not yellow, not in an avoided family, and clear of `taken`. */
function freeHue(from: number, avoid: readonly HueFamily[], taken: readonly number[], apart: number, clockwiseFirst: boolean): number | null {
  const ok = (h: number) => !isYellow(h) && avoid.every((a) => hueDistance(h, a.h) >= a.within) && taken.every((t) => hueDistance(h, t) >= apart);
  for (let d = 0; d <= 180; d += 2) {
    const a = (from + (clockwiseFirst ? d : -d) + 360) % 360;
    if (ok(a)) return a;
    const b = (from + (clockwiseFirst ? -d : d) + 360) % 360;
    if (ok(b)) return b;
  }
  return null;
}

export interface WorldSpec {
  palette: Palette;
  /** Usually the slug. */
  seed: string;
  base?: number;
  opts?: WorldOptions;
}

/**
 * Worlds for a set of cards that sit together on a band. Each card starts from its own cover hue
 * and moves the shortest distance that keeps it out of the hue families in `avoid` (the band it
 * sits on, the band next door) and clearly apart from every card placed before it. The first card
 * moves least, so the best book stays truest to its cover. Pure, and the same on every visit.
 */
export function spreadWorlds(specs: readonly WorldSpec[], avoid: readonly HueFamily[] = []): World[] {
  const taken: number[] = [];
  return specs.map(({ palette, seed, base = 88, opts = {} }) => {
    const raw = seededHue(palette, seed);
    const clockwise = ((hashString(seed) >>> 4) & 1) === 1;
    let h: number | null = null;
    // Only a very crowded band has to settle for less than the full gap.
    for (let apart = HUE_APART; h === null && apart >= 0; apart -= 8) h = freeHue(offYellow(raw), avoid, taken, apart, clockwise);
    if (h === null) h = offYellow(raw);
    taken.push(h);
    return solveWorld(h, worldSaturation(palette, raw, opts), base, opts.ink ?? "accent");
  });
}

/** A second ground for a feature panel: a near neighbour of its world, under the same rules. */
export function companionWorld(w: World, avoid: readonly HueFamily[] = [], base = w.l, ink: "accent" | "deep" = "accent"): World {
  // Of the hues that are allowed, the one whose distance from the world's own is nearest to 34 degrees.
  let h = w.h;
  let best = Infinity;
  for (let d = 0; d < 360; d += 2) {
    const c = (w.h + d) % 360;
    const score = Math.abs(hueDistance(c, w.h) - 34);
    if (score < best && freeHue(c, avoid, [], 0, true) === c) {
      best = score;
      h = c;
    }
  }
  return solveWorld(h, w.s, base, ink);
}

/** Motifs for cards side by side: each book's own, stepped on when it would repeat its neighbour's. */
export function spreadMotifs(seeds: readonly string[]): number[] {
  const out: number[] = [];
  for (const seed of seeds) {
    let m = worldMotif(seed);
    if (out.length && out[out.length - 1] === m) m = (m + 1) % WORLD_MOTIFS;
    out.push(m);
  }
  return out;
}

/** CSS custom properties for a world, plus the angle its motif is drawn at. */
export function worldVars(w: World, seed = ""): Record<string, string> {
  return { "--w-h": String(w.h), "--w-s": `${w.s}%`, "--w-l": `${w.l}%`, "--w-a": `${20 + ((hashString(seed) >>> 5) % 6) * 25}deg` };
}

export function worldMotif(seed: string): number {
  return (hashString(seed) >>> 11) % WORLD_MOTIFS;
}

const sampled = new Map<string, Promise<Palette | null>>();
const settled = new Map<string, Palette | null>();
const STORE = "nn.palette.v1:";

/** A palette already known for this cover in this session, without doing any work. */
export function knownPalette(coverUrl: string | null): Palette | null | undefined {
  if (!coverUrl) return null;
  if (settled.has(coverUrl)) return settled.get(coverUrl);
  try {
    const raw = sessionStorage.getItem(STORE + coverUrl);
    if (raw) {
      const p = JSON.parse(raw) as Palette | null;
      settled.set(coverUrl, p);
      return p;
    }
  } catch {
    /* storage blocked: sample again */
  }
  return undefined;
}

/** Cover hosts that never send CORS headers: their pixels can't be read, so asking only costs a request and a console error. */
const UNREADABLE_HOSTS = /(^|\.)(books\.google\.com|books\.googleusercontent\.com)$/i;

/** Whether a cover's pixels can be read for its colour at all. */
export function canSampleCover(coverUrl: string): boolean {
  try {
    return !UNREADABLE_HOSTS.test(new URL(coverUrl, "https://localhost").hostname);
  } catch {
    return false;
  }
}

/**
 * Samples a cover's dominant colour from its smallest rendition. Resolves null when the image
 * cannot be read (no CORS headers, tainted canvas, offline): callers fall back to the title palette.
 */
export function sampleCover(coverUrl: string | null): Promise<Palette | null> {
  if (!coverUrl || typeof document === "undefined") return Promise.resolve(null);
  if (!canSampleCover(coverUrl)) {
    settled.set(coverUrl, null);
    return Promise.resolve(null);
  }
  const known = knownPalette(coverUrl);
  if (known !== undefined) return Promise.resolve(known);
  const pending = sampled.get(coverUrl);
  if (pending) return pending;
  // The site's own copy, or Open Library's; other hosts refuse cross-origin reads, so don't ask.
  const src = sampleSrc(coverUrl);
  if (!src) return Promise.resolve(null);
  const job = new Promise<Palette | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    const done = (p: Palette | null) => {
      settled.set(coverUrl, p);
      try {
        sessionStorage.setItem(STORE + coverUrl, JSON.stringify(p));
      } catch {
        /* fine */
      }
      resolve(p);
    };
    const timer = window.setTimeout(() => done(null), 6000);
    img.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        if (img.naturalWidth < 8) return done(null);
        const w = 24;
        const h = 36;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return done(null);
        ctx.drawImage(img, 0, 0, w, h);
        done(dominantPalette(ctx.getImageData(0, 0, w, h).data));
      } catch {
        // A cross-origin cover without CORS headers taints the canvas.
        done(null);
      }
    };
    img.src = src;
  });
  sampled.set(coverUrl, job);
  return job;
}

/**
 * True when an image's pixels are all close to one colour: a cover scan that came out solid
 * black or blank. Real covers, even dark ones, have type and artwork that vary the light.
 */
export function isBlankPixels(pixels: ArrayLike<number>): boolean {
  const n = Math.floor(pixels.length / 4);
  if (n === 0) return false;
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const y = 0.2126 * pixels[i * 4] + 0.7152 * pixels[i * 4 + 1] + 0.0722 * pixels[i * 4 + 2];
    sum += y;
    sumSq += y * y;
  }
  const mean = sum / n;
  const sd = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  return sd < 6;
}

const blankChecks = new Map<string, Promise<boolean>>();

/**
 * Checks an Open Library cover for a solid-colour scan. Resolves false whenever the image can't
 * be read, so a cover is only ever swapped for the designed one on clear evidence.
 */
export function coverLooksBlank(coverUrl: string | null): Promise<boolean> {
  if (!coverUrl || typeof document === "undefined" || !/covers\.openlibrary\.org/i.test(coverUrl)) return Promise.resolve(false);
  const known = blankChecks.get(coverUrl);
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
      try {
        if (img.naturalWidth < 8) return resolve(false);
        const canvas = document.createElement("canvas");
        canvas.width = 24;
        canvas.height = 36;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(false);
        ctx.drawImage(img, 0, 0, 24, 36);
        resolve(isBlankPixels(ctx.getImageData(0, 0, 24, 36).data));
      } catch {
        resolve(false);
      }
    };
    img.src = coverAt(coverUrl, "S") ?? coverUrl;
  });
  blankChecks.set(coverUrl, job);
  return job;
}
