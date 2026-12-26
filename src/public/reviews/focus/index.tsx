// Focus: the chip factory. A pen and watercolour loop of a fab at work runs across the top of the
// page, washed pale so the book comes first. The scene is drawn with its middle left empty: the
// cover stands there, over the point every overhead rail runs to, and breaks out of the picture.
// No review words live here: headline, text and key ideas come from the payload via ../parts.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Cover } from "../../components/Cover";
import { OwnerLink } from "../../components/OwnerLink";
import { useBookPalette } from "../../components/Wash";
import { byline } from "../../lib/books";
import { paletteVars } from "../../lib/color";
import type { ReviewDesignProps } from "../index";
import { ReviewCrumb, ReviewEssay, ReviewLinks, ReviewStatus } from "../parts";
import { wantsStill } from "./Loop";
import narrowLoop from "./factory-narrow.mp4";
import narrowStill from "./factory-narrow.webp";
import wideLoop from "./factory-wide.mp4";
import wideStill from "./factory-wide.webp";
import "./focus.css";

/** A phone held upright gets its own cut: the middle of the scene, and a file a third of the size. */
const NARROW = "(max-width: 520px)";

// This file is fetched before the page is opened (see WarmUp in PublicApp), and the still with it,
// so the factory is already there when the page appears.
if (typeof window !== "undefined" && typeof window.matchMedia === "function") new Image().src = window.matchMedia(NARROW).matches ? narrowStill : wideStill;

/** The film for this screen, or null when a still picture is kinder: motion turned off, or a data saver on. */
function pickLoop(): string | null {
  if (wantsStill()) return null;
  return window.matchMedia(NARROW).matches ? narrowLoop : wideLoop;
}

/**
 * The factory. The still is always there and is the film's first frame, so nothing jumps when the
 * film starts, and nothing is missing where a browser will not play it by itself. It runs only
 * while it is on screen.
 */
function Factory() {
  const [loop, setLoop] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [held, setHeld] = useState(false);
  const film = useRef<HTMLVideoElement>(null);

  useEffect(() => setLoop(pickLoop()), []);

  useEffect(() => {
    const v = film.current;
    if (!v || !loop) return;
    v.muted = true; // React leaves the attribute out, and iOS only plays a silent film unasked
    const play = () => void v.play().catch(() => {});
    if (held) {
      v.pause();
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      play();
      return;
    }
    const watch = new IntersectionObserver((entries) => (entries[entries.length - 1].isIntersecting ? play() : v.pause()));
    watch.observe(v);
    return () => watch.disconnect();
  }, [loop, held]);

  return (
    <div className="fo-scene">
      <div className="fo-scene__picture" aria-hidden="true">
        <picture>
          <source media={NARROW} srcSet={narrowStill} />
          <img className="fo-scene__still" src={wideStill} alt="" width={2400} height={720} decoding="async" {...{ fetchpriority: "high" }} />
        </picture>
        {loop && <video ref={film} className={`fo-scene__film${running ? " is-running" : ""}`} src={loop} muted loop playsInline preload="auto" tabIndex={-1} disablePictureInPicture onPlaying={() => setRunning(true)} />}
      </div>
      <div className="fo-scene__wash" aria-hidden="true" />
      {running && (
        <button type="button" className="fo-scene__hold" aria-pressed={held} aria-label="Pause the animation" onClick={() => setHeld((h) => !h)}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            {held ? <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /> : <path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z" fill="currentColor" />}
          </svg>
        </button>
      )}
    </div>
  );
}

export default function FocusReview({ book, site }: ReviewDesignProps) {
  const { palette } = useBookPalette(book);
  const authors = byline(book.authors);
  return (
    <article className="nn-review nn-greview fo" data-design="focus" style={paletteVars(palette) as CSSProperties} aria-labelledby="nn-review-book">
      <header className="fo-hero">
        <Factory />
        <div className="nn-wrap fo-hero__crumbs">
          <ReviewCrumb book={book} site={site} />
          <OwnerLink target={{ kind: "books", slug: book.slug }} />
        </div>
        <div className="fo-hero__book">
          <Cover key={book.slug} book={book} size="L" eager hero />
        </div>
        <div className="nn-wrap fo-hero__text">
          <p className="nn-eyebrow nn-eyebrow--accent">A review of</p>
          <h1 id="nn-review-book" className="nn-greview__title">
            {book.title}
          </h1>
          {book.subtitle && <p className="nn-greview__subtitle">{book.subtitle}</p>}
          {authors && <p className="nn-greview__author">by {authors}</p>}
        </div>
      </header>
      <div className="nn-wrap nn-review__body">
        <ReviewStatus book={book} />
        <ReviewEssay book={book} />
        <ReviewLinks book={book} />
      </div>
    </article>
  );
}
