import { useEffect, useState, type CSSProperties } from "react";
import { bookWorld, knownPalette, paletteFromSeed, paletteVars, sampleCover, worldMotif, worldVars, type Palette } from "../lib/color";

interface Washable {
  title: string;
  cover_url: string | null;
  slug?: string;
}

/**
 * The palette for a book: sampled from its cover when the browser lets us read the pixels,
 * otherwise derived from the title. `settled` turns true once the answer is known either way.
 */
export function useBookPalette(book: Washable, enabled = true): { palette: Palette; settled: boolean } {
  const seed = paletteFromSeed(book.title);
  const [state, setState] = useState<{ key: string; palette: Palette | null } | null>(() => {
    const known = knownPalette(book.cover_url);
    return known === undefined ? null : { key: book.cover_url ?? "", palette: known };
  });
  const key = book.cover_url ?? "";

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const known = knownPalette(book.cover_url);
    if (known !== undefined) {
      setState({ key, palette: known });
      return;
    }
    void sampleCover(book.cover_url).then((p) => {
      if (live) setState({ key, palette: p });
    });
    return () => {
      live = false;
    };
  }, [book.cover_url, key, enabled]);

  const current = state && state.key === key ? state : null;
  return { palette: current?.palette ?? seed, settled: current !== null };
}

/** A soft colour wash behind a hero. It fades in over plain paper once the colour is known. */
export function Wash({ book, className }: { book: Washable; className?: string }) {
  const { palette, settled } = useBookPalette(book);
  return <div className={`nn-wash${settled ? " is-settled" : ""}${className ? ` ${className}` : ""}`} style={paletteVars(palette) as CSSProperties} aria-hidden="true" />;
}

/**
 * A book's own colour world, as inline custom properties plus the motif it wears. It starts from
 * the title (so it is there on first paint, and without any pixel data) and moves to the cover's
 * colour once that is known. Nothing here is written per book: a new favourite gets its own.
 */
export function useBookWorld(book: Washable | null | undefined, opts: { base?: number; enabled?: boolean } = {}): { style: CSSProperties | undefined; motif: number } {
  const enabled = Boolean(book) && opts.enabled !== false;
  const { palette } = useBookPalette(book ?? { title: "", cover_url: null }, enabled);
  if (!book || !enabled) return { style: undefined, motif: 0 };
  const seed = book.slug ?? book.title;
  return { style: worldVars(bookWorld(palette, seed, opts.base), seed) as CSSProperties, motif: worldMotif(seed) };
}
