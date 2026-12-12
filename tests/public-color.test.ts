import { describe, expect, it } from "vitest";
import { bookWorld, contrastRatio, dominantPalette, hashString, hslToRgb, isBlankPixels, luminance, paletteFromSeed, paletteVars, rgbToHsl, worldMotif, worldVars, WORLD_MOTIFS } from "../src/public/lib/color";

function pixels(...colours: Array<[number, number, number, number?]>): number[] {
  return colours.flatMap(([r, g, b, a = 255]) => [r, g, b, a]);
}

describe("colour helpers", () => {
  it("hashes strings stably", () => {
    expect(hashString("The Snowball")).toBe(hashString("The Snowball"));
    expect(hashString("The Snowball")).not.toBe(hashString("The Snowbal"));
    expect(hashString("")).toBe(0x811c9dc5);
  });

  it("derives the same pleasant palette for a title every time", () => {
    const a = paletteFromSeed("Thinking, Fast and Slow");
    expect(a).toEqual(paletteFromSeed("  thinking, fast and slow "));
    expect(a.h).toBeGreaterThanOrEqual(0);
    expect(a.h).toBeLessThan(360);
    expect(a.s).toBeGreaterThanOrEqual(34);
    expect(a.s).toBeLessThan(50);
  });

  it("converts RGB to HSL", () => {
    expect(rgbToHsl(255, 0, 0)).toEqual([0, 100, 50]);
    expect(rgbToHsl(0, 0, 255).map(Math.round)).toEqual([240, 100, 50]);
    expect(rgbToHsl(128, 128, 128)[1]).toBe(0);
    const [h] = rgbToHsl(164, 67, 42);
    expect(h).toBeGreaterThan(5);
    expect(h).toBeLessThan(20);
  });

  it("finds the dominant colourful hue and ignores white, black and transparent pixels", () => {
    const blue: [number, number, number] = [40, 90, 200];
    const data = pixels([255, 255, 255], [255, 255, 255], [0, 0, 0], blue, blue, blue, [200, 40, 40], [10, 200, 10, 0]);
    const p = dominantPalette(data);
    expect(p).not.toBeNull();
    expect(p!.h).toBeGreaterThan(200);
    expect(p!.h).toBeLessThan(240);
    expect(p!.s).toBeLessThanOrEqual(62);
  });

  it("returns null for a grey or empty image so callers fall back to the title palette", () => {
    expect(dominantPalette(pixels([120, 120, 120], [240, 240, 240], [10, 10, 10]))).toBeNull();
    expect(dominantPalette([])).toBeNull();
  });

  it("exposes a palette as CSS custom properties", () => {
    expect(paletteVars({ h: 28, s: 40 })).toEqual({ "--tone-h": "28", "--tone-s": "40%" });
  });

  it("spots a solid black or blank cover scan, but not a dark cover with type", () => {
    const solid = (r: number, g: number, b: number) => new Uint8ClampedArray(Array.from({ length: 864 }, () => [r, g, b, 255]).flat());
    expect(isBlankPixels(solid(3, 3, 3))).toBe(true);
    expect(isBlankPixels(solid(250, 250, 250))).toBe(true);
    const dark = solid(12, 12, 20);
    for (let i = 0; i < 864; i += 7) dark.set([235, 220, 180, 255], i * 4);
    expect(isBlankPixels(dark)).toBe(false);
    expect(isBlankPixels([])).toBe(false);
  });

  it("gives every book a colour world light enough for the accent text, and never yellow", () => {
    const accent = luminance(0xa4, 0x43, 0x2a);
    for (let h = 0; h < 360; h += 3) {
      for (const s of [24, 40, 62]) {
        for (const base of [80, 86, 90]) {
          const w = bookWorld({ h, s }, "some-book", base);
          expect(contrastRatio(luminance(...hslToRgb(w.h, w.s, w.l)), accent)).toBeGreaterThanOrEqual(4.5);
          expect(w.l).toBeLessThanOrEqual(96);
          expect(w.h > 40 && w.h < 72).toBe(false);
        }
      }
    }
  });

  it("derives a world, its motif and its angle from the book alone, the same on every visit", () => {
    const p = paletteFromSeed("The Selfish Gene");
    expect(bookWorld(p, "the-selfish-gene")).toEqual(bookWorld(p, "the-selfish-gene"));
    expect(worldVars(bookWorld(p, "the-selfish-gene"), "the-selfish-gene")).toEqual(worldVars(bookWorld(p, "the-selfish-gene"), "the-selfish-gene"));
    const motifs = new Set(["lying", "the-selfish-gene", "the-most-important-thing", "how-to-win-friends-and-influence-people", "thinking-fast-and-slow", "the-snowball", "chip-war", "noise"].map(worldMotif));
    for (const m of motifs) expect(m).toBeLessThan(WORLD_MOTIFS);
    expect(motifs.size).toBeGreaterThan(1);
    expect(hslToRgb(0, 100, 50)).toEqual([255, 0, 0]);
    expect(hslToRgb(240, 100, 50)).toEqual([0, 0, 255]);
  });
});
