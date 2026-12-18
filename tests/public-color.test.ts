import { describe, expect, it } from "vitest";
import { ALLTIME_AVOID, BANDS, bookWorld, canSampleCover, companionWorld, HUE_APART, hueDistance, spreadMotifs, spreadWorlds, contrastRatio, dominantPalette, hashString, hslToRgb, isBlankPixels, luminance, paletteFromSeed, paletteVars, rgbToHsl, worldMotif, worldVars, WORLD_MOTIFS } from "../src/public/lib/color";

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

  // The lightest text a "deep" scope sets (.nn-deep in bands.css): the deep accent and the darkened greys.
  const deepText = Math.max(luminance(0x7f, 0x32, 0x20), luminance(0x4f, 0x45, 0x3c));
  const accentText = luminance(0xa4, 0x43, 0x2a);
  const onGround = (w: { h: number; s: number; l: number }, text: number) => contrastRatio(luminance(...hslToRgb(w.h, w.s, w.l)), text);

  it("keeps the deeper, richer grounds (the lead, the feature panel) light and AA against their darker text", () => {
    for (let h = 0; h < 360; h += 3) {
      for (const s of [24, 40, 62]) {
        const deep = bookWorld({ h, s }, "some-book", 82, { ink: "deep", rich: 10 });
        expect(onGround(deep, deepText)).toBeGreaterThanOrEqual(4.5);
        expect(deep.l).toBeGreaterThanOrEqual(74);
        expect(deep.h > 40 && deep.h < 72).toBe(false);
        // Deeper and richer than the same book's ordinary card world, never lighter.
        const plain = bookWorld({ h, s }, "some-book", 90);
        expect(deep.l).toBeLessThanOrEqual(plain.l);
        expect(deep.s).toBeGreaterThanOrEqual(plain.s);
      }
    }
  });

  it("holds every fixed band to AA for the text it carries, keeps them light, and none of them yellow", () => {
    for (const band of Object.values(BANDS)) {
      expect(onGround(band, band.ink === "deep" ? deepText : accentText)).toBeGreaterThanOrEqual(4.5);
      expect(band.l).toBeGreaterThanOrEqual(80);
      expect(band.h > 40 && band.h < 72).toBe(false);
    }
    // The bands are told apart by hue as well as by motif.
    expect(hueDistance(BANDS.reviews.h, BANDS.year.h)).toBeGreaterThan(60);
    expect(hueDistance(BANDS.year.h, BANDS.alltime.h)).toBeGreaterThan(60);
    // The all-time band has real presence now: clearly deeper than the paper-pale slate it was.
    expect(BANDS.alltime.l).toBeLessThan(88);
  });

  it("measures hue distance the short way round the wheel", () => {
    expect(hueDistance(350, 10)).toBe(20);
    expect(hueDistance(10, 350)).toBe(20);
    expect(hueDistance(0, 180)).toBe(180);
    expect(hueDistance(100, 100)).toBe(0);
  });

  const ALL_TIME = ["how-to-win-friends-and-influence-people", "the-selfish-gene", "the-most-important-thing", "thinking-fast-and-slow", "lying"];
  const inFamily = (h: number) => ALLTIME_AVOID.some((f) => hueDistance(h, f.h) < f.within);

  it("gives adjacent all-time cards clearly different hues, none in the year band's greens or the band's own blue", () => {
    const cases = [
      // The live trouble: covers that sample green, mint and olive, plus a blue and a yellow.
      [128, 150, 96, 214, 58],
      // Every cover the same green: still five distinct worlds.
      [120, 120, 120, 120, 120],
      [222, 222, 100, 100, 60],
      [14, 16, 18, 20, 22],
    ].map((hues) => hues.map((h, i) => ({ palette: { h, s: 40 }, seed: ALL_TIME[i], base: i === 0 ? 82 : 90, opts: i === 0 ? { ink: "deep" as const, rich: 10 } : {} })));
    // And with no cover data at all, from the titles alone.
    cases.push(ALL_TIME.map((slug, i) => ({ palette: paletteFromSeed(slug), seed: slug, base: i === 0 ? 82 : 90, opts: i === 0 ? { ink: "deep" as const, rich: 10 } : {} })));
    for (const specs of cases) {
      const worlds = spreadWorlds(specs, ALLTIME_AVOID);
      expect(worlds).toEqual(spreadWorlds(specs, ALLTIME_AVOID));
      worlds.forEach((w, i) => {
        expect(hueDistance(w.h, BANDS.year.h)).toBeGreaterThanOrEqual(58);
        expect(inFamily(w.h)).toBe(false);
        expect(w.h > 40 && w.h < 72).toBe(false);
        expect(onGround(w, i === 0 ? deepText : accentText)).toBeGreaterThanOrEqual(4.5);
        // Not only the next card: every pair on the band is kept apart, since the grid puts any two side by side.
        for (let j = 0; j < i; j++) expect(hueDistance(w.h, worlds[j].h)).toBeGreaterThanOrEqual(HUE_APART);
      });
    }
  });

  it("moves a card no further than it must: a cover already clear of the bands keeps its own hue", () => {
    const [w] = spreadWorlds([{ palette: { h: 300, s: 40 }, seed: "" }], ALLTIME_AVOID);
    expect(w.h).toBe(300);
    const [g] = spreadWorlds([{ palette: { h: 150, s: 40 }, seed: "" }], ALLTIME_AVOID);
    expect(hueDistance(g.h, 150)).toBeLessThanOrEqual(12);
    // With nothing to avoid and no neighbours it is just the book's own world.
    expect(spreadWorlds([{ palette: { h: 120, s: 40 }, seed: "the-selfish-gene" }])[0]).toEqual(bookWorld({ h: 120, s: 40 }, "the-selfish-gene"));
  });

  it("gives the feature panel a second ground near its own, under the same rules", () => {
    for (let h = 0; h < 360; h += 5) {
      const [w] = spreadWorlds([{ palette: { h, s: 40 }, seed: "the-snowball", base: 82, opts: { ink: "deep", rich: 10 } }], ALLTIME_AVOID);
      const second = companionWorld(w, ALLTIME_AVOID, w.l, "deep");
      expect(inFamily(second.h)).toBe(false);
      expect(second.h > 40 && second.h < 72).toBe(false);
      expect(onGround(second, deepText)).toBeGreaterThanOrEqual(4.5);
      // Two tones, not one: even in the narrow teal gap between the greens and the blues.
      expect(hueDistance(second.h, w.h)).toBeGreaterThanOrEqual(15);
      expect(hueDistance(second.h, w.h)).toBeLessThanOrEqual(80);
    }
  });

  it("does not repeat a motif on the card next door", () => {
    const motifs = spreadMotifs(ALL_TIME);
    expect(motifs).toEqual(spreadMotifs(ALL_TIME));
    for (let i = 1; i < motifs.length; i++) expect(motifs[i]).not.toBe(motifs[i - 1]);
    for (const m of motifs) expect(m).toBeLessThan(WORLD_MOTIFS);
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

describe("cover colour sampling", () => {
  it("does not ask hosts that never allow their pixels to be read", () => {
    expect(canSampleCover("https://books.google.com/books/content?id=OdpWOjo7EeQC&printsec=frontcover&img=1")).toBe(false);
    expect(canSampleCover("http://books.google.com/books/content?id=x")).toBe(false);
    expect(canSampleCover("https://covers.openlibrary.org/b/id/12968901-M.jpg")).toBe(true);
    expect(canSampleCover("/covers/local.jpg")).toBe(true);
  });
});
