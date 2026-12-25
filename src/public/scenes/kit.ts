// What the scenes are drawn with: the stage, scatter, and a few shapes used more than once.

export interface SceneArt {
  /** Ground colour behind the drawing. */
  bg: string;
  /** SVG markup inside the 800 by 600 stage. Written here by hand, never from data. */
  art: string;
}

/** `n` pieces of markup, one per index. */
export const R = (n: number, piece: (i: number) => string): string => Array.from({ length: n }, (_, i) => piece(i)).join("");
/** A fixed scatter: the same number for the same index, between 0 and 1. */
export const rnd = (i: number): number => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
/** The point a piece turns or grows about. */
export const o = (x: number, y: number): string => `transform-origin:${x}px ${y}px`;

export const hand =
  "M-6 60C-34 52-40 20-36-6L-50-30q-4-12 6-14 8 0 12 10l10 20-4-46q0-12 9-12t10 12l5 40 4-50q1-12 10-11t9 12l-1 50 11-42q3-11 12-8t6 13L38 0q-2 44-18 58z";

export const fish = (c: string, e: string): string =>
  `<path d="M0 0c30-40 100-40 134 0-34 40-104 40-134 0z" fill="${c}"/><path d="M10 0l-46-32v64z" fill="${c}"/><circle cx="104" cy="-8" r="7" fill="${e}"/><path d="M80-20q-14 20 0 40" fill="none" stroke="${e}" stroke-width="5"/>`;

export const gear = (x: number, y: number, r: number, n: number, c: string, h: string): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>${R(n,i=>`<rect x="${x-r*.13}" y="${y-r*1.17}" width="${r*.26}" height="${r*.34}" rx="4" fill="${c}" transform="rotate(${i*360/n} ${x} ${y})"/>`)}<circle cx="${x}" cy="${y}" r="${r*.55}" fill="${h}"/>${R(3,i=>`<path d="M${x-r*.09} ${y-r*.7}h${r*.18}v${r*.7}h-${r*.18}z" fill="${c}" transform="rotate(${i*120} ${x} ${y})"/>`)}<circle cx="${x}" cy="${y}" r="${r*.2}" fill="${c}"/>`;

/** Water across the whole stage and down to the foot, waves `h` high, moving by one wave at a time. */
export const tide = (y: number, c: string, d: number, back = false, h = 34): string =>
  `<g class="a-go" style="--x0:${back ? -160 : 0}px;--x:${back ? 0 : -160}px;--d:${d}s"><path d="M-10 ${y}${R(7, () => `q40-${h} 80 0t80 0`)}V620H-10z" fill="${c}"/></g>`;
export const cloud = (x: number, y: number, s: number, c: string): string => `<path transform="translate(${x} ${y}) scale(${s})" d="M-80 30a34 34 0 0 1 8-67 52 52 0 0 1 96-14 42 42 0 0 1 60 40 22 22 0 0 1-4 41z" fill="${c}"/>`;
/** Small lights in the top part of the stage; every third one twinkles. */
export const stars = (n: number, h: number, c: string): string =>
  R(n, (i) => `<circle ${i % 3 ? "" : `class="a-pulse" style="--d:${(1 + rnd(i) * 2).toFixed(2)}s"`} cx="${(rnd(i + 4) * 800).toFixed(0)}" cy="${(rnd(i + 30) * h).toFixed(0)}" r="${(2 + rnd(i) * 3).toFixed(1)}" fill="${c}"/>`);
/** Something that drifts across the stage and comes round again. `at` is how far along it starts, 0 to 1. */
export const cross = (piece: string, d: number, at = 0, back = false): string =>
  `<g class="a-go" style="--x0:${back ? 960 : -160}px;--x:${back ? -160 : 960}px;--d:${d}s;--w:${(-d * at).toFixed(2)}s;transform:translateX(${(back ? 960 - 1120 * at : 1120 * at - 160).toFixed(0)}px)">${piece}</g>`;
/** Something that falls (or, with `up`, rises) through the stage from `at`, 0 to 1. At rest it stays there. */
export const fall = (piece: string, d: number, at: number, up = false, drift = 0): string => {
  const y = up ? 720 - 840 * at : 840 * at - 120;
  return `<g class="a-go" style="--y0:${up ? 720 : -120}px;--y:${up ? -120 : 720}px;--x:${drift}px;--d:${d.toFixed(2)}s;--w:${(-d * at).toFixed(2)}s;transform:translate(${(drift * at).toFixed(0)}px,${y.toFixed(0)}px)">${piece}</g>`;
};
