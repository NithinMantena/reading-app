// Chip War: silicon and lithography. A graphite hero where a wafer is exposed die by die under
// violet light, copper traces that draw themselves toward the review as the page scrolls, a light
// cleanroom-white body for reading, and a wafer → die → transistor scale to close.
// Palette: graphite, silicon silver, EUV violet and teal thin-film, copper and gold traces.
// No review words live here: headline, text and key ideas come from the payload via ../parts.
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Cover } from "../../components/Cover";
import { OwnerLink } from "../../components/OwnerLink";
import { Reveal } from "../../components/Reveal";
import { byline, formatDate } from "../../lib/books";
import { prefersReducedMotion } from "../../lib/motion";
import { sceneRequest, type SceneRequest } from "../../scene3d/gate";
import type { LeadFlourishProps, ReviewDesignProps } from "../index";
import { ReviewCrumb, ReviewEssay, ReviewLinks, ReviewStatus } from "../parts";
import { DieDrawing, DieShot, TraceStrip, TransistorDrawing, Wafer, WaferDrawing } from "./art";
import "./chip-war.css";

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// The 3D scene and its library are fetched only when the page shows the scene (see scene3d/gate.ts).
const SceneBand = lazy(() => import("../../scene3d/SceneBand"));
const loadFab = () => import("../../scene3d/fab").then((m) => m.default);

/**
 * Feeds the page's scroll-linked pieces. One passive listener, one frame per scroll, all reads
 * before all writes:
 *   --cw-s on each [data-cw-s]: how far the hero has scrolled away (0 to 1); tilts the wafer.
 *     It is a registered, non-inherited property set only on the three elements that use it, so
 *     a scroll frame never restyles the wafer's few hundred dies.
 *   --t on each [data-cw-t]: how far that element has come up the screen (0 to 1); draws traces.
 * The wafer's endless animations are paused while the hero is off screen.
 */
function useScrollVars(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion()) return;
    const hero = root.querySelector<HTMLElement>(".cw-hero");
    const tracked = [...root.querySelectorAll<HTMLElement | SVGElement>("[data-cw-t]")];
    const tilted = [...root.querySelectorAll<HTMLElement | SVGElement>("[data-cw-s]")];
    let frame = 0;
    let lastS = "";
    let awake = true;
    const paint = () => {
      frame = 0;
      const vh = window.innerHeight || 1;
      const h = hero?.getBoundingClientRect();
      const rects = tracked.map((el) => el.getBoundingClientRect());
      if (h) {
        const s = clamp01(-h.top / Math.max(1, h.height)).toFixed(3);
        if (s !== lastS) {
          lastS = s;
          for (const el of tilted) el.style.setProperty("--cw-s", s);
        }
        const visible = h.bottom > 0 && h.top < vh;
        if (visible !== awake) {
          awake = visible;
          root.classList.toggle("is-asleep", !visible);
        }
      }
      tracked.forEach((el, i) => {
        const r = rects[i];
        if (r.bottom < -vh || r.top > vh * 2) return;
        el.style.setProperty("--t", clamp01((vh * 0.94 - r.top) / (r.height + vh * 0.4)).toFixed(3));
      });
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request, { passive: true });
    paint();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
    };
  }, [ref]);
}

/** Three scales of the book's subject. The figures are schematic; the captions are plain facts. */
const STEPS = [
  { key: "wafer", scale: "1×", name: "The wafer", fact: "A disc of silicon, 300 mm across.", Art: WaferDrawing },
  { key: "die", scale: "30×", name: "One die", fact: "A single chip, about a centimetre wide.", Art: DieDrawing },
  { key: "transistor", scale: "30,000,000×", name: "One transistor", fact: "Fins and a gate, measured in nanometres.", Art: TransistorDrawing },
] as const;

/** Decades from a metre down to a nanometre, and where the three drawings sit on that line. */
const DECADES: Array<[string, number]> = [
  ["1 m", 0],
  ["1 mm", 33.333],
  ["1 µm", 66.667],
  ["1 nm", 100],
];
const PINS = [5.8, 22.2, 88.9];

function ScaleBand() {
  return (
    <section className="cw-scale" aria-labelledby="cw-scale-title">
      <div className="nn-wrap">
        <header className="cw-scale__head">
          <p className="cw-mono cw-scale__eyebrow">Scale</p>
          <h2 id="cw-scale-title" className="cw-scale__title">
            From wafer to transistor
          </h2>
        </header>
        <ol className="cw-steps">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.key} className="cw-step">
              <figure className="cw-step__fig">
                <div className="cw-step__art">
                  <s.Art />
                </div>
                <figcaption className="cw-step__text">
                  <span className="cw-mono cw-step__scale">
                    <span className="cw-step__no" aria-hidden="true">
                      {i + 1}
                    </span>
                    {s.scale}
                  </span>
                  <span className="cw-step__name">{s.name}</span>
                  <span className="cw-step__fact">{s.fact}</span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </ol>
        <Reveal kind="fade" className="cw-ruler" role="img" aria-label="A scale from one metre down to one nanometre. The wafer sits near a third of a metre, the die near a centimetre and the transistor near ten nanometres.">
          <span className="cw-ruler__bar" aria-hidden="true">
            <span className="cw-ruler__fill" />
          </span>
          {PINS.map((at, i) => (
            <span key={i} className="cw-ruler__pin cw-mono" style={{ left: `${at}%`, "--k": i } as CSSProperties} aria-hidden="true">
              {i + 1}
            </span>
          ))}
          {DECADES.map(([label, at]) => (
            <span key={label} className={`cw-ruler__tick cw-mono${at === 0 ? " is-first" : at === 100 ? " is-last" : ""}`} style={{ left: `${at}%` }} aria-hidden="true">
              {label}
            </span>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/**
 * The hero with the scene: a chip factory at work across the top of the page, the book's cover
 * standing in front of it, and the title beneath. The scene is a backdrop only.
 */
function StageHero({ book, scene, authors, reading, finished }: { book: ReviewDesignProps["book"]; scene: SceneRequest; authors: string | null; reading: boolean; finished: string | null }) {
  return (
    <header className="cw-stage">
      <div className="cw-stage__band">
        <Suspense fallback={null}>
          <SceneBand load={loadFab} seek={scene.seek} />
        </Suspense>
        <div className="cw-stage__shade" aria-hidden="true" />
        <div className="nn-wrap cw-stage__crumbs">
          <ReviewCrumb book={book} />
          <OwnerLink target={{ kind: "books", slug: book.slug }} />
        </div>
        <span className="cw-stage__cover">
          <Cover key={book.slug} book={book} size="L" eager hero tilt={false} decorative />
        </span>
      </div>
      <div className="nn-wrap cw-stage__text">
        <p className="cw-mono cw-kicker">
          <span className="cw-kicker__die" aria-hidden="true" />A review of
        </p>
        <h1 id="nn-review-book" className="cw-title">
          {book.title}
        </h1>
        {book.subtitle && <p className="cw-subtitle">{book.subtitle}</p>}
        <div className="cw-stage__by">
          {authors && <p className="cw-author">by {authors}</p>}
          <p className="cw-mono cw-chip">
            {reading && <span className="cw-chip__dot" aria-hidden="true" />}
            {reading ? "Reading now" : finished ? `Finished ${finished}` : "Finished"}
          </p>
        </div>
      </div>
    </header>
  );
}

export default function ChipWarReview({ book }: ReviewDesignProps) {
  const ref = useRef<HTMLElement>(null);
  useScrollVars(ref);
  const authors = byline(book.authors);
  const reading = book.status === "reading";
  const finished = formatDate(book.finished_on) ?? (book.finished_year ? String(book.finished_year) : null);
  // Read once, so the page does not change shape under the reader.
  const [scene] = useState(() => sceneRequest());
  return (
    <article ref={ref} className="nn-review cw" data-design="chip-war" aria-labelledby="nn-review-book">
      {scene ? (
        <StageHero book={book} scene={scene} authors={authors} reading={reading} finished={finished} />
      ) : (
        <header className="cw-hero">
          <DieShot />
          <div className="cw-hero__glow" aria-hidden="true" />
          <div className="nn-wrap cw-hero__in">
            <div className="cw-hero__crumbs">
              <ReviewCrumb book={book} />
              <OwnerLink target={{ kind: "books", slug: book.slug }} />
            </div>
            <div className="cw-hero__text">
              <p className="cw-mono cw-kicker">
                <span className="cw-kicker__die" aria-hidden="true" />A review of
              </p>
              <h1 id="nn-review-book" className="cw-title">
                {book.title}
              </h1>
              {book.subtitle && <p className="cw-subtitle">{book.subtitle}</p>}
              <div className="cw-hero__meta">
                <span className="cw-hero__cover">
                  <Cover key={book.slug} book={book} size="M" eager hero tilt={false} />
                </span>
                <div className="cw-hero__by">
                  {authors && <p className="cw-author">by {authors}</p>}
                  <p className="cw-mono cw-chip">
                    {reading && <span className="cw-chip__dot" aria-hidden="true" />}
                    {reading ? "Reading now" : finished ? `Finished ${finished}` : "Finished"}
                  </p>
                </div>
              </div>
            </div>
            <figure className="cw-hero__art">
              <Wafer />
              <figcaption className="cw-mono cw-caption">
                <span>Silicon wafer, 300 mm</span>
              </figcaption>
            </figure>
          </div>
        </header>
      )}
      <TraceStrip />
      <div className="cw-body">
        <div className="nn-wrap nn-review__body">
          {!reading && <ReviewStatus book={book} />}
          <ReviewEssay book={book} />
        </div>
      </div>
      <ScaleBand />
      <div className="cw-foot">
        <div className="nn-wrap nn-review__body">
          <ReviewLinks book={book} />
        </div>
      </div>
    </article>
  );
}

/** For the home page's lead story: a small wafer rising behind the book, swept once by violet light. */
export function LeadFlourish(_props: LeadFlourishProps) {
  return (
    <span className="cw-lead" aria-hidden="true">
      <span className="cw-lead__disc">
        <span className="cw-lead__film" />
        <span className="cw-lead__grid" />
        <span className="cw-lead__beam" />
      </span>
    </span>
  );
}
