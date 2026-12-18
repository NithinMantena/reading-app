import { describe, expect, it } from "vitest";
import { coverSrc, isPlainPixels, mirroredCover, mirrorFileName, olCoverKey, remoteCover, sampleSrc, type CoverMirror } from "../src/public/lib/covers";
import { coverLinks, coverMirror, jpegSize, mirrorCovers, mirrorWanted } from "../scripts/coverMirror";
import { sitePreloadHref, vendorChunk } from "../vite.config";

const OL = "https://covers.openlibrary.org/b/id/7839953-M.jpg";
const MIRROR: CoverMirror = { dir: "covers/", have: { "id-7839953": "SML", "id-1": "M" } };

describe("cover addresses", () => {
  it("names Open Library covers by what they point at", () => {
    expect(olCoverKey(OL)).toBe("id-7839953");
    expect(olCoverKey("https://covers.openlibrary.org/b/isbn/9780143127741-L.jpg?default=false")).toBe("isbn-9780143127741");
    expect(olCoverKey("https://covers.openlibrary.org/b/olid/OL7353617M-S.jpg")).toBe("olid-OL7353617M");
    expect(olCoverKey("https://books.google.com/books/content?id=abc&img=1")).toBeNull();
    expect(olCoverKey("https://covers.openlibrary.org/b/id/../../x-M.jpg")).toBeNull();
    expect(olCoverKey(null)).toBeNull();
    expect(mirrorFileName("id-7839953", "L")).toBe("id-7839953-L.jpg");
  });

  it("uses the site's own copy when the build made one, in the size asked for", () => {
    expect(mirroredCover(OL, "L", MIRROR, "/reading-app/")).toBe("/reading-app/covers/id-7839953-L.jpg");
    expect(coverSrc(OL, "S", MIRROR, "/reading-app/")).toBe("/reading-app/covers/id-7839953-S.jpg");
    // Size not copied, cover not copied, no copies at all: the original address.
    expect(coverSrc("https://covers.openlibrary.org/b/id/1-M.jpg", "L", MIRROR, "/")).toBe("https://covers.openlibrary.org/b/id/1-L.jpg");
    expect(coverSrc("https://covers.openlibrary.org/b/id/2-M.jpg", "M", MIRROR, "/")).toBe("https://covers.openlibrary.org/b/id/2-M.jpg");
    expect(coverSrc(OL, "L", null, "/")).toBe("https://covers.openlibrary.org/b/id/7839953-L.jpg");
    expect(coverSrc("https://books.google.com/books/content?id=a&zoom=1", "M", MIRROR, "/")).toBe("https://books.google.com/books/content?id=a&zoom=1");
    expect(coverSrc(null, "M", MIRROR, "/")).toBeNull();
  });

  it("asks Open Library for a clean 404 when a looked-up cover is missing", () => {
    expect(remoteCover("https://covers.openlibrary.org/b/isbn/9780143127741-M.jpg", "L")).toBe("https://covers.openlibrary.org/b/isbn/9780143127741-L.jpg?default=false");
    expect(remoteCover("https://covers.openlibrary.org/b/isbn/9780143127741-M.jpg?default=false", "S")).toBe("https://covers.openlibrary.org/b/isbn/9780143127741-S.jpg?default=false");
    // A cover id always exists: left exactly as stored.
    expect(remoteCover(OL, "L")).toBe("https://covers.openlibrary.org/b/id/7839953-L.jpg");
  });

  it("asks Google Books for a sharper image when the cover is shown large", () => {
    const g = "https://books.google.com/books/content?id=OdpWOjo7EeQC&printsec=frontcover&img=1&zoom=1&imgtk=AFLRE7";
    expect(remoteCover(g, "L")).toBe("https://books.google.com/books/content?id=OdpWOjo7EeQC&printsec=frontcover&img=1&zoom=2&imgtk=AFLRE7");
    expect(remoteCover(g, "M")).toBe(g);
    expect(remoteCover("https://books.google.com/books/publisher/content?id=x&img=1&zoom=1", "L")).toBe("https://books.google.com/books/publisher/content?id=x&img=1&zoom=2");
    // A link that already asks for another size, or isn't a Google Books cover, is left alone.
    expect(remoteCover("https://books.google.com/books/content?id=x&zoom=3", "L")).toBe("https://books.google.com/books/content?id=x&zoom=3");
    expect(remoteCover("https://example.com/cover.jpg?zoom=1", "L")).toBe("https://example.com/cover.jpg?zoom=1");
  });

  it("samples colour only from copies the browser may read", () => {
    expect(sampleSrc(OL, MIRROR, "/")).toBe("/covers/id-7839953-S.jpg");
    expect(sampleSrc("https://covers.openlibrary.org/b/id/1-L.jpg", MIRROR, "/")).toBe("/covers/id-1-M.jpg");
    expect(sampleSrc("https://covers.openlibrary.org/b/id/5-L.jpg", MIRROR, "/")).toBe("https://covers.openlibrary.org/b/id/5-S.jpg");
    // Google Books sends no CORS headers: no request just to be refused.
    expect(sampleSrc("https://books.google.com/books/content?id=a", MIRROR, "/")).toBeNull();
    expect(sampleSrc(null, MIRROR, "/")).toBeNull();
  });
});

/** w×h RGBA pixels of one colour, with `marks` pixels of another. */
function image(w: number, h: number, base: [number, number, number], marks = 0, mark: [number, number, number] = [255, 255, 255]): number[] {
  const out: number[] = [];
  for (let i = 0; i < w * h; i++) out.push(...(i < marks ? mark : base), 255);
  return out;
}

describe("plain covers", () => {
  it("spots a blank scan and a cloth binding with only its spine lettered", () => {
    expect(isPlainPixels(image(32, 48, [3, 3, 3]))).toBe(true);
    expect(isPlainPixels(image(32, 48, [250, 250, 250]))).toBe(true);
    // Red cloth, 2% of the face taken up by spine lettering and a shadow.
    expect(isPlainPixels(image(32, 48, [214, 72, 64], 30, [40, 20, 20]))).toBe(true);
  });

  it("keeps real covers, even minimal ones", () => {
    // A pale cover with a large title: about a fifth of the face is type.
    expect(isPlainPixels(image(32, 48, [236, 233, 225], 320, [20, 20, 20]))).toBe(false);
    // Artwork in two colour fields.
    expect(isPlainPixels(image(32, 48, [40, 90, 160], 700, [230, 120, 40]))).toBe(false);
    expect(isPlainPixels([])).toBe(false);
  });

  it("ignores transparent pixels", () => {
    const px = image(10, 10, [200, 30, 30]);
    for (let i = 0; i < 40; i++) px[i * 4 + 3] = 0;
    expect(isPlainPixels(px)).toBe(true);
  });
});

/** A minimal JPEG: SOI, an APP0 segment and a baseline frame header of the given size. */
function jpeg(width: number, height: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9]);
}

describe("build-time cover copies", () => {
  it("reads a JPEG's size and refuses anything else", () => {
    expect(jpegSize(jpeg(180, 270))).toEqual({ width: 180, height: 270 });
    expect(jpegSize(new TextEncoder().encode("<html>not found</html>"))).toBeNull();
    expect(jpegSize(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull();
  });

  it("collects each Open Library cover once from the public lists", () => {
    const site = {
      reading_now: [{ cover_url: OL }],
      up_next: [{ cover_url: OL }, { cover_url: "https://books.google.com/books/content?id=a" }, { cover_url: null }],
      finished: [{ cover_url: "https://covers.openlibrary.org/b/id/42-M.jpg" }],
      journal: [{ cover_url: "https://covers.openlibrary.org/b/id/99-M.jpg" }],
    };
    expect(coverLinks(site)).toEqual([OL, "https://covers.openlibrary.org/b/id/42-M.jpg"]);
    expect(coverLinks(null)).toEqual([]);
  });

  it("copies every size it can and skips what fails, without throwing", async () => {
    const requested: string[] = [];
    const fake = (async (input: RequestInfo | URL) => {
      const url = String(input);
      requested.push(url);
      if (url.endsWith("/public/site")) return new Response(JSON.stringify({ reading_now: [], up_next: [{ cover_url: OL }], finished: [{ cover_url: "https://covers.openlibrary.org/b/id/42-M.jpg" }] }));
      if (url.includes("/42-L.jpg")) return new Response("missing", { status: 404 });
      if (url.includes("/42-S.jpg")) return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 1, 0, 1, 1, 1, 0x11, 0]));
      return new Response(jpeg(180, 270));
    }) as typeof fetch;
    const { manifest, files } = await mirrorCovers({ apiUrl: "https://abc.supabase.co/", fetchImpl: fake, concurrency: 2 });
    expect(requested[0]).toBe("https://abc.supabase.co/functions/v1/api/v1/public/site");
    expect(manifest).toEqual({ dir: "covers/", have: { "id-7839953": "SML", "id-42": "M" } });
    expect(files.map((f) => f.fileName).sort()).toEqual(["covers/id-42-M.jpg", "covers/id-7839953-L.jpg", "covers/id-7839953-M.jpg", "covers/id-7839953-S.jpg"]);
  });

  it("builds without copies when the payload can't be read", async () => {
    const down = (async () => new Response("bad gateway", { status: 502 })) as typeof fetch;
    expect(await mirrorCovers({ apiUrl: "https://abc.supabase.co", fetchImpl: down })).toEqual({ manifest: null, files: [] });
    const offline = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    expect(await mirrorCovers({ apiUrl: "https://abc.supabase.co", fetchImpl: offline })).toEqual({ manifest: null, files: [] });
  });

  it("runs in CI or when asked, never for sample data or without a backend", () => {
    const live = { VITE_SUPABASE_URL: "https://abc.supabase.co" };
    expect(mirrorWanted({ ...live, CI: "true" })).toBe(true);
    expect(mirrorWanted({ ...live, NN_COVER_MIRROR: "1" })).toBe(true);
    expect(mirrorWanted(live)).toBe(false);
    expect(mirrorWanted({ ...live, CI: "true", NN_COVER_MIRROR: "0" })).toBe(false);
    expect(mirrorWanted({ ...live, CI: "true", VITE_PUBLIC_FIXTURE: "1" })).toBe(false);
    expect(mirrorWanted({ CI: "true", VITE_SUPABASE_URL: "%VITE_SUPABASE_URL%" })).toBe(false);
  });

  it("hands the site no copies outside a production build", async () => {
    const plugin = coverMirror({ CI: "true", VITE_SUPABASE_URL: "https://abc.supabase.co" });
    const hook = plugin.config as (c: object, e: { command: "serve" | "build"; mode: string }) => Promise<{ define: Record<string, string> }>;
    expect(await hook({}, { command: "serve", mode: "test" })).toEqual({ define: { __NN_COVER_MIRROR__: "null" } });
  });
});

describe("page loading", () => {
  it("preloads the public payload from the backend's own origin", () => {
    expect(sitePreloadHref("https://abc.supabase.co")).toBe("https://abc.supabase.co/functions/v1/api/v1/public/site");
    expect(sitePreloadHref("https://abc.supabase.co/")).toBe("https://abc.supabase.co/functions/v1/api/v1/public/site");
    expect(sitePreloadHref(undefined)).toBeNull();
    expect(sitePreloadHref("%VITE_SUPABASE_URL%")).toBeNull();
  });

  it("keeps libraries in chunks of their own so they stay cached across deploys", () => {
    expect(vendorChunk("/app/node_modules/react-dom/cjs/react-dom.production.min.js")).toBe("react");
    expect(vendorChunk("/app/node_modules/@remix-run/router/dist/router.js")).toBe("react");
    expect(vendorChunk("C:\\app\\node_modules\\react\\index.js")).toBe("react");
    expect(vendorChunk("/app/node_modules/@supabase/auth-js/dist/module/index.js")).toBe("supabase");
    expect(vendorChunk("/app/node_modules/@dnd-kit/core/dist/core.esm.js")).toBe("dnd-kit");
    expect(vendorChunk("/app/node_modules/react-markdown/index.js")).toBeUndefined();
    expect(vendorChunk("/app/src/public/pages/Home.tsx")).toBeUndefined();
  });
});
