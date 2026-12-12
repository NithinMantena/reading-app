import { useEffect, useState, type CSSProperties } from "react";
import { byline, coverAt, type CoverSize } from "../lib/books";
import { coverLooksBlank, paletteFromSeed } from "../lib/color";

export interface CoverBook {
  slug: string;
  title: string;
  authors: string[];
  cover_url: string | null;
}

interface CoverProps {
  book: CoverBook;
  size?: Exclude<CoverSize, "S">;
  /** Load straight away (heroes); grids stay lazy. */
  eager?: boolean;
  /** The title is already in text next to the cover, so the image is presentational. */
  decorative?: boolean;
  /** Tilt toward the pointer and lift. */
  tilt?: boolean;
  /** Marks the page's main cover: the landing spot for the open-the-book transition. */
  hero?: boolean;
  className?: string;
}

/** Cover URLs that have finished loading in this session, so a hero can start from the grid's copy. */
const loaded = new Set<string>();

type LoadState = "loading" | "ok" | "failed";

/**
 * A book cover at a fixed 2:3 ratio. Underneath every image sits a designed placeholder (title and
 * author typeset on a colour derived from the title); it shows while the image loads and stays
 * when there is no cover or it fails.
 */
export function Cover({ book, size = "M", eager = false, decorative = false, tilt = true, hero = false, className }: CoverProps) {
  const src = coverAt(book.cover_url, size);
  const lowSrc = size === "L" ? coverAt(book.cover_url, "M") : null;
  const [state, setState] = useState<LoadState>(src ? (loaded.has(src) ? "ok" : "loading") : "failed");
  const [showLow] = useState(() => Boolean(lowSrc && lowSrc !== src && loaded.has(lowSrc) && !(src && loaded.has(src))));

  useEffect(() => {
    setState(src ? (loaded.has(src) ? "ok" : "loading") : "failed");
  }, [src]);

  // A scan that came out solid black or blank shows the designed cover instead.
  // Runs only once the real cover has loaded, so it never competes with first paint and is
  // skipped entirely for covers that fail anyway.
  useEffect(() => {
    if (state !== "ok") return;
    let live = true;
    void coverLooksBlank(book.cover_url).then((blank) => {
      if (live && blank) setState("failed");
    });
    return () => {
      live = false;
    };
  }, [book.cover_url, state]);

  const pal = paletteFromSeed(book.title);
  const authors = byline(book.authors);
  const label = `Cover of ${book.title}${authors ? ` by ${authors}` : ""}`;
  const failed = state === "failed";
  const style = { "--ph-h": pal.h, "--ph-s": `${pal.s}%` } as CSSProperties;

  return (
    <span
      className={["nn-cover", `is-${state}`, className ?? ""].filter(Boolean).join(" ")}
      style={style}
      data-cover={book.slug}
      data-cover-hero={hero ? "" : undefined}
      data-tilt={tilt ? "" : undefined}
    >
      <span className="nn-cover__face">
        <span className="nn-cover__ph" role={failed && !decorative ? "img" : undefined} aria-label={failed && !decorative ? label : undefined} aria-hidden={failed && !decorative ? undefined : true}>
          <span className="nn-cover__ph-title">{book.title}</span>
          {authors && <span className="nn-cover__ph-author">{authors}</span>}
        </span>
        {showLow && lowSrc && !failed && <img className="nn-cover__img nn-cover__img--low" src={lowSrc} alt="" aria-hidden="true" width={200} height={300} />}
        {src && !failed && (
          <img
            className="nn-cover__img"
            src={src}
            alt={decorative ? "" : label}
            width={200}
            height={300}
            loading={eager ? "eager" : "lazy"}
            {...(eager ? { fetchpriority: "high" } : {})}
            decoding="async"
            onLoad={(e) => {
              // Open Library answers a missing cover with a 1×1 image rather than an error.
              if (e.currentTarget.naturalWidth < 8) {
                setState("failed");
                return;
              }
              loaded.add(src);
              setState("ok");
            }}
            onError={() => setState("failed")}
          />
        )}
        <span className="nn-cover__sheen" aria-hidden="true" />
      </span>
    </span>
  );
}
