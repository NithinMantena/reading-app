import { useEffect, useRef, useState, type CSSProperties } from "react";
import { byline, type CoverSize } from "../lib/books";
import { paletteFromSeed } from "../lib/color";
import { coverLooksPlain, coverSrc, imageLooksPlain, mirroredCover, remoteCover, whenScrollerNear } from "../lib/covers";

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
/** Covers (by their original link) found to be a blank scan or a plain binding: the designed cover stands in. */
const plain = new Set<string>();

type LoadState = "loading" | "ok" | "failed";

function initialState(src: string | null, url: string | null): LoadState {
  if (!src || (url && plain.has(url))) return "failed";
  return loaded.has(src) ? "ok" : "loading";
}

/**
 * A book cover at a fixed 2:3 ratio. Underneath every image sits a designed placeholder (title and
 * author typeset on a colour derived from the title); it shows while the image loads and stays
 * when there is no cover, it fails, or it turns out to be a blank scan or a plain cloth binding.
 *
 * The image comes from the site's own copy when the build made one (fast, same origin), falling
 * back to the original address if that copy is missing.
 */
export function Cover({ book, size = "M", eager = false, decorative = false, tilt = true, hero = false, className }: CoverProps) {
  const url = book.cover_url;
  const own = mirroredCover(url, size);
  // Set to the cover link whose own copy failed, so a different book starts from its copy again.
  const [remoteFor, setRemoteFor] = useState<string | null>(null);
  const src = own && remoteFor !== url ? own : remoteCover(url, size);
  // A large cover can start from the medium one the grid already showed, while it loads.
  const [lowSrc] = useState(() => {
    if (size !== "L" || (src && loaded.has(src))) return null;
    return [coverSrc(url, "M"), remoteCover(url, "M")].find((c) => c && c !== src && loaded.has(c)) ?? null;
  });
  const [state, setState] = useState<LoadState>(() => initialState(src, url));
  const [near, setNear] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setState(initialState(src, url));
  }, [src, url]);

  // A lazy cover in a row that scrolls sideways loads with the rest of its row (see whenScrollerNear).
  useEffect(() => {
    if (eager || near || !imgRef.current) return;
    return whenScrollerNear(imgRef.current, () => setNear(true));
  }, [eager, near, src]);

  // An image from another site can't be read straight away: check a small readable copy once it
  // has loaded, so the check never competes with first paint.
  useEffect(() => {
    if (state !== "ok" || !url || !src || src === own) return;
    let live = true;
    void coverLooksPlain(url).then((isPlain) => {
      if (!live || !isPlain) return;
      plain.add(url);
      setState("failed");
    });
    return () => {
      live = false;
    };
  }, [url, src, own, state]);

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
        {lowSrc && !failed && <img className="nn-cover__img nn-cover__img--low" src={lowSrc} alt="" aria-hidden="true" width={200} height={300} />}
        {src && !failed && (
          <img
            ref={imgRef}
            className="nn-cover__img"
            src={src}
            alt={decorative ? "" : label}
            width={200}
            height={300}
            loading={eager || near ? "eager" : "lazy"}
            {...(eager ? { fetchpriority: "high" } : {})}
            decoding="async"
            onLoad={(e) => {
              const img = e.currentTarget;
              // Open Library answers some missing covers with a 1×1 image rather than an error.
              // The site's own copies can be checked for a blank or plain-cloth scan before they are
              // ever shown; other sites' images are checked afterwards (see above).
              if (img.naturalWidth < 8 || (url && imageLooksPlain(img))) {
                if (url && img.naturalWidth >= 8) plain.add(url);
                setState("failed");
                return;
              }
              loaded.add(src);
              setState("ok");
            }}
            onError={() => {
              // The site's copy is missing (an old page after a deploy): try the original.
              if (src === own && url) setRemoteFor(url);
              else setState("failed");
            }}
          />
        )}
        <span className="nn-cover__sheen" aria-hidden="true" />
      </span>
    </span>
  );
}
