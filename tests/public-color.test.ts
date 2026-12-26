import { describe, expect, it } from "vitest";
import { canSampleCover, dominantPalette, hashString, paletteFromSeed, paletteVars, rgbToHsl } from "../src/public/lib/color";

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
});

describe("cover colour sampling", () => {
  it("does not ask hosts that never allow their pixels to be read", () => {
    expect(canSampleCover("https://books.google.com/books/content?id=OdpWOjo7EeQC&printsec=frontcover&img=1")).toBe(false);
    expect(canSampleCover("http://books.google.com/books/content?id=x")).toBe(false);
    expect(canSampleCover("https://covers.openlibrary.org/b/id/12968901-M.jpg")).toBe(true);
    expect(canSampleCover("/covers/local.jpg")).toBe(true);
  });
});
