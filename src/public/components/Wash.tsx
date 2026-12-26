import { useEffect, useState, type CSSProperties } from "react";
import { knownPalette, paletteFromSeed, paletteVars, sampleCover, type Palette } from "../lib/color";

interface Washable {
  title: string;
  cover_url: string | null;
}

/**
 * The palette for a book: sampled from its cover when the browser lets us read the pixels,
 * otherwise derived from the title. `settled` turns true once the answer is known either way.
 */
export function useBookPalette(book: Washable): { palette: Palette; settled: boolean } {
  const seed = paletteFromSeed(book.title);
  const [state, setState] = useState<{ key: string; palette: Palette | null } | null>(() => {
    const known = knownPalette(book.cover_url);
    return known === undefined ? null : { key: book.cover_url ?? "", palette: known };
  });
  const key = book.cover_url ?? "";

  useEffect(() => {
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
  }, [book.cover_url, key]);

  const current = state && state.key === key ? state : null;
  return { palette: current?.palette ?? seed, settled: current !== null };
}

/** A soft colour wash behind a hero. It fades in over plain paper once the colour is known. */
export function Wash({ book, className }: { book: Washable; className?: string }) {
  const { palette, settled } = useBookPalette(book);
  return <div className={`nn-wash${settled ? " is-settled" : ""}${className ? ` ${className}` : ""}`} style={paletteVars(palette) as CSSProperties} aria-hidden="true" />;
}
