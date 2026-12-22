import { useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Paper, PAPER_TONES, type PaperKind } from "../components/Papers";
import { hasReview, homeReviews, reviewsInProgress, shownRating } from "../lib/books";
import { chance } from "../table/pack";
import { useTitle } from "../site";
import type { PublicBook, PublicSite } from "../types";

const NARROW = "(max-width: 759px)";

function useNarrow(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const q = window.matchMedia(NARROW);
      q.addEventListener("change", changed);
      return () => q.removeEventListener("change", changed);
    },
    () => window.matchMedia(NARROW).matches,
    () => true,
  );
}

/** How a row is shared out: each number is one paper's part of the width. */
const ROWS_WIDE = [[7, 5], [4, 3, 5], [5, 4, 4], [3, 6, 3], [5, 7], [4, 4, 3, 3]];
const ROWS_NARROW = [[1], [6, 5], [1], [4, 5]];

interface Sheet {
  book: PublicBook;
  kind: PaperKind;
  tone: number;
  style: CSSProperties;
}

/** Rows of papers with every size, colour and tilt drawn from a seed, so a shuffle is a new seed. */
export function scatter(books: readonly PublicBook[], seed: number, narrow: boolean): Sheet[][] {
  let throws = 0;
  const roll = () => chance(`s${seed}.${throws++}`);
  const options = narrow ? ROWS_NARROW : ROWS_WIDE;
  const rows: Sheet[][] = [];
  const left = [...books];
  let last = "";
  while (left.length) {
    let i = rows.length ? Math.floor(roll() * options.length) : 0;
    if (options[i].join() === last) i = (i + 1) % options.length;
    last = options[i].join();
    const parts = options[i].slice(0, left.length);
    const widest = Math.max(...parts);
    rows.push(
      left.splice(0, parts.length).map((book, k) => {
        const big = parts.length === 1 || (!narrow && (parts[k] >= 5 || parts[k] === widest));
        const kind: PaperKind = !rows.length && k === 0 ? "picture" : big ? (roll() < 0.75 ? "picture" : "note") : roll() < 0.45 ? "score" : roll() < 0.4 ? "note" : "picture";
        const tone = kind === "picture" ? (roll() < 0.7 ? 7 : 1 + Math.floor(roll() * 2)) : Math.floor(roll() * PAPER_TONES.length);
        const style = {
          "--g": parts[k],
          "--t": `${((roll() - 0.5) * (parts.length === 1 && narrow ? 3 : 6)).toFixed(2)}deg`,
          "--m": `${Math.round(roll() * (narrow ? 22 : 90))}px`,
          "--ar": (1.05 + roll() * 0.65).toFixed(2),
          "--cw": `${28 + Math.round(roll() * 14)}%`,
          // A sheet alone in a wide row would be enormous: it keeps to one side instead.
          ...(parts.length === 1 && !narrow ? { maxWidth: "58%" } : {}),
        } as CSSProperties;
        return { book, kind, tone, style };
      }),
    );
  }
  return rows;
}

function Papers({ books, seed, narrow }: { books: PublicBook[]; seed: number; narrow: boolean }) {
  const rows = useMemo(() => scatter(books, seed, narrow), [books, seed, narrow]);
  return (
    <div className="ft-papers" key={seed}>
      {rows.map((row) => (
        <div key={row[0].book.slug} className="ft-papers__row">
          {row.map((s) => (
            <Paper key={s.book.slug} book={s.book} kind={s.kind} tone={PAPER_TONES[s.tone]} style={s.style} />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Every review, as papers left all over the table. His written reviews lead; a review that is on
 * its way follows under a heading of its own; then the books he has rated without reviewing,
 * which show a score and never pass for a review.
 */
export default function Reviews({ site }: { site: PublicSite }) {
  useTitle("Reviews");
  const narrow = useNarrow();
  const [seed, setSeed] = useState(1);
  const written = useMemo(() => homeReviews(site).books, [site]);
  const coming = useMemo(() => reviewsInProgress(site), [site]);
  const rated = useMemo(() => site.finished.filter((b) => shownRating(b) !== null && !hasReview(b)), [site]);
  return (
    <div className="ft-revs ft-wood">
      <div className="ft-revs__head">
        <h1 className="nn-h1">Reviews</h1>
        <p>{written.length > 0 ? "Every review here is in my own words." : "The first review is on its way."}</p>
        {written.length + rated.length > 2 && (
          <button type="button" className="nn-btn" onClick={() => setSeed((n) => n + 1)}>
            Shuffle the papers
          </button>
        )}
      </div>
      {written.length > 0 && <Papers books={written} seed={seed} narrow={narrow} />}
      {coming.length > 0 && (
        <section aria-labelledby="nn-revsoon-title">
          <h2 id="nn-revsoon-title" className="ft-h2 ft-revs__h">
            {coming.length === 1 ? "A review on the way" : "Reviews on the way"}
          </h2>
          <div className="ft-papers">
            <div className="ft-papers__row ft-papers__row--coming">
              {coming.map((b, i) => (
                <Paper key={b.slug} book={b} kind="picture" tone={PAPER_TONES[7]} style={{ "--g": 1, "--t": `${i % 2 ? 1.4 : -1.2}deg` } as CSSProperties} />
              ))}
            </div>
          </div>
        </section>
      )}
      {rated.length > 0 && (
        <section aria-labelledby="nn-rated-title">
          <h2 id="nn-rated-title" className="ft-h2 ft-revs__h">
            Rated, not reviewed
          </h2>
          <Papers books={rated} seed={seed} narrow={narrow} />
        </section>
      )}
    </div>
  );
}
