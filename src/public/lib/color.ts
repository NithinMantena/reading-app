// Colour helpers: a palette for each book, sampled from its cover when the browser allows it and
// derived from the title otherwise. The pure parts are covered by tests/public-color.test.ts.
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
