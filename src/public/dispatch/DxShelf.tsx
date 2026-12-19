// /books as "The library": every finished book, narrowed from one clean row of filters (kept in
// the address, so a filtered shelf can be shared), shown as a wall of covers or as a ledger, and
// grouped by the year it was finished under a big year numeral.
import { useMemo, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { TLink } from "../components/TLink";
import {
  byline,
  filterBooks,
  formatDate,
  groupByYear,
  hasWrittenReview,
  isBookArrival,
  isFiltered,
  NO_FILTER,
  parseShelfFilter,
  pluralise,
  reviewPath,
  shelfFilterQuery,
  topicsInUse,
  type ShelfFilter,
} from "../lib/books";
import { useSiteState, useTitle } from "../site";
import type { PublicBook, PublicSite } from "../types";
import { BigCount, PageHead } from "./indexParts";
import { Plate, Score } from "./parts";
import "./dispatch-index.css";

const RATING_STEPS = [9, 8] as const;

type View = "wall" | "list";

/** "11 Dec": the year is already the group's heading. */
function dayMonth(iso: string | null): string | null {
  return formatDate(iso, "short")?.replace(/\s\d{4}$/, "") ?? null;
}

export default function DxShelf({ site }: { site: PublicSite }) {
  const { now } = useSiteState();
  const [params, setParams] = useSearchParams();
  useTitle("Library");

  const filter = useMemo(() => parseShelfFilter(params), [params]);
  const view: View = params.get("view") === "list" ? "list" : "wall";
  const topics = useMemo(() => topicsInUse(site.finished), [site]);
  const years = useMemo(() => groupByYear(site.finished).map((g) => ({ year: g.year, count: g.books.length })), [site]);
  const anyReviewed = useMemo(() => site.finished.some(hasWrittenReview), [site]);
  const ratingSteps = useMemo(() => RATING_STEPS.filter((r) => site.finished.some((b) => b.rating !== null && b.rating >= r)), [site]);
  const shown = useMemo(() => filterBooks(site.finished, filter), [site, filter]);
  const groups = useMemo(() => groupByYear(shown), [shown]);

  const total = site.finished.length;
  const filtered = isFiltered(filter);
  // The raw value keeps a trailing space while typing; the parsed filter is trimmed.
  const typed = params.get("q") ?? "";

  /** Writes the filters (and the view, when it is not the default) to the address. */
  const write = (next: ShelfFilter, nextView: View = view, rawQ?: string) => {
    const p = new URLSearchParams(shelfFilterQuery(rawQ === undefined ? next : { ...next, q: "" }).slice(1));
    if (rawQ !== undefined && rawQ.trim()) p.set("q", rawQ.slice(0, 80));
    if (nextView === "list") p.set("view", "list");
    setParams(p, { replace: true, preventScrollReset: true });
  };

  const yearValue = filter.year === null ? "" : String(filter.year);
  const yearKnown = filter.year === null || years.some((y) => (y.year ?? "earlier") === filter.year);
  const topicKnown = !filter.topic || topics.some((t) => t.topic === filter.topic);
  const ratingKnown = filter.minRating === null || (ratingSteps as readonly number[]).includes(filter.minRating);
  const since = site.stats.first_year;
  // The first row or so of covers loads straight away; the rest wait until they are near.
  let eager = 5;

  return (
    <div className="dx-wrap dx-lib">
      <PageHead
        kicker="Everything I've read"
        title="The library"
        dek={total > 0 ? "Newest first, with a score for the best of them. Search it, or narrow it down by year, topic or score." : "Nothing finished yet. The first book will appear here."}
        side={total > 0 ? <BigCount n={total} label={`${total === 1 ? "book" : "books"} finished${since ? ` since ${since}` : ""}`} /> : undefined}
      />

      {total > 0 && (
        <form className="dx-lib__find" role="search" aria-label="Find a book" onSubmit={(e) => e.preventDefault()}>
          <div className="dx-lib__field dx-lib__field--q">
            <label className="dx-lib__label" htmlFor="dx-lib-q">
              Search
            </label>
            <span className="dx-lib__search">
              <svg className="dx-lib__glass" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
                <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="M13 13l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <input
                id="dx-lib-q"
                className="dx-lib__input"
                type="search"
                inputMode="search"
                autoComplete="off"
                maxLength={80}
                placeholder="Title, author or topic"
                value={typed}
                onChange={(e) => write(filter, view, e.target.value)}
              />
            </span>
          </div>

          {years.length > 1 && (
            <Field id="dx-lib-year" label="Year" value={yearValue} onChange={(v) => write({ ...filter, year: v === "" ? null : v === "earlier" ? "earlier" : Number(v) })}>
              <option value="">Any year</option>
              {years.map((y) => (
                <option key={y.year ?? "earlier"} value={y.year ?? "earlier"}>
                  {y.year ?? "Earlier"} ({y.count})
                </option>
              ))}
              {!yearKnown && <option value={yearValue}>{yearValue}</option>}
            </Field>
          )}

          {topics.length > 0 && (
            <Field id="dx-lib-topic" label="Topic" value={filter.topic ?? ""} onChange={(v) => write({ ...filter, topic: v || null })}>
              <option value="">Any topic</option>
              {topics.map((t) => (
                <option key={t.topic} value={t.topic}>
                  {t.topic} ({t.count})
                </option>
              ))}
              {!topicKnown && filter.topic && <option value={filter.topic}>{filter.topic}</option>}
            </Field>
          )}

          {(ratingSteps.length > 0 || filter.minRating !== null) && (
            <Field id="dx-lib-score" label="Score" value={filter.minRating === null ? "" : String(filter.minRating)} onChange={(v) => write({ ...filter, minRating: v ? Number(v) : null })}>
              <option value="">Any score</option>
              {ratingSteps.map((r) => (
                <option key={r} value={r}>
                  {r} and up
                </option>
              ))}
              {!ratingKnown && filter.minRating !== null && <option value={filter.minRating}>{filter.minRating} and up</option>}
            </Field>
          )}

          {(anyReviewed || filter.reviewedOnly) && (
            <label className="dx-lib__check">
              <input type="checkbox" checked={filter.reviewedOnly} onChange={(e) => write({ ...filter, reviewedOnly: e.target.checked })} />
              <span className="dx-lib__box" aria-hidden="true" />
              <span>Reviewed only</span>
            </label>
          )}
        </form>
      )}

      {total > 0 && (
        <div className="dx-lib__bar">
          <p className="dx-lib__status" role="status" aria-live="polite">
            {filtered ? (shown.length === total ? `All ${total} books match` : `${shown.length} of ${total} books`) : `All ${total}, newest first`}
          </p>
          {filtered && (
            <button type="button" className="dx-ix-linkbtn" onClick={() => write(NO_FILTER)}>
              Clear filters
            </button>
          )}
          <div className="dx-lib__views" role="group" aria-label="Show the books as">
            <button type="button" className="dx-lib__view" aria-pressed={view === "wall"} onClick={() => write(filter, "wall", typed)}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
                <path d="M1.5 1.5h5v6h-5zM9.5 1.5h5v6h-5zM1.5 9.5h5v5h-5zM9.5 9.5h5v5h-5z" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              Covers
            </button>
            <button type="button" className="dx-lib__view" aria-pressed={view === "list"} onClick={() => write(filter, "list", typed)}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
                <path d="M1 3h14M1 8h14M1 13h14" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              List
            </button>
          </div>
        </div>
      )}

      {total > 0 && shown.length === 0 && (
        <div className="dx-ix-none">
          <p className="dx-ix-none__big">Nothing on the shelf matches that.</p>
          <p className="dx-ix-none__text">
            Try another topic, a different year or a looser score{filter.q ? <>, or check the spelling of “{filter.q}”</> : null}.
          </p>
          <button type="button" className="dx-ix-btn" onClick={() => write(NO_FILTER)}>
            Clear filters
          </button>
        </div>
      )}

      {groups.map((g) => {
        const id = `dx-lib-${g.year ?? "earlier"}`;
        const first = eager;
        eager = Math.max(0, eager - g.books.length);
        return (
          <section key={g.year ?? "earlier"} className="dx-lib__year" aria-labelledby={id}>
            <header className="dx-lib__yhead">
              {g.year === null ? (
                <h2 id={id} className="dx-lib__yn dx-lib__yn--word">
                  Earlier
                </h2>
              ) : (
                <h2 id={id} className="dx-lib__yn">
                  {/* Set as two lines of two digits beside the books on a wide screen. */}
                  <span className="dx-lib__yd" aria-hidden="true">
                    <span>{String(g.year).slice(0, 2)}</span>
                    <span>{String(g.year).slice(2)}</span>
                  </span>
                  <span className="dx-sr">{g.year}</span>
                </h2>
              )}
              <p className="dx-lib__ycount">
                {pluralise(g.books.length, "book")}
                {g.year === null ? ", finish date not recorded" : ""}
              </p>
            </header>
            {view === "wall" ? <Wall books={g.books} now={now} eager={first} /> : <Ledger books={g.books} now={now} />}
          </section>
        );
      })}
    </div>
  );
}

function Field({ id, label, value, onChange, children }: { id: string; label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <div className="dx-lib__field">
      <label className="dx-lib__label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className={`dx-lib__select${value ? " is-set" : ""}`} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </div>
  );
}

function Marks({ book, now }: { book: PublicBook; now: number }) {
  const fresh = isBookArrival(book, now);
  const reviewed = hasWrittenReview(book);
  if (book.rating === null && !fresh && !reviewed) return null;
  return (
    <span className="dx-lib__marks">
      {book.rating !== null && <Score value={book.rating} size="s" />}
      {reviewed && <span className="dx-lib__tag">Reviewed</span>}
      {fresh && <span className="dx-lib__tag dx-lib__tag--new">New</span>}
    </span>
  );
}

function Wall({ books, now, eager }: { books: PublicBook[]; now: number; eager: number }) {
  return (
    <ul className="dx-lib__wall">
      {books.map((b, i) => (
        <li key={b.slug}>
          <TLink to={`/books/${b.slug}`} morph className="dx-lib__book">
            <Plate book={b} eager={i < eager} />
            <span className="dx-lib__name">{b.title}</span>
            <span className="dx-lib__by">{byline(b.authors)}</span>
            <Marks book={b} now={now} />
          </TLink>
          {/* His written review gets its own way in; a sibling link, as links cannot nest. */}
          {hasWrittenReview(b) && (
            <TLink to={reviewPath(b.slug)} className="dx-lib__review" aria-label={`Read the review of ${b.title}`}>
              Read the review <span aria-hidden="true">→</span>
            </TLink>
          )}
        </li>
      ))}
    </ul>
  );
}

function Ledger({ books, now }: { books: PublicBook[]; now: number }) {
  return (
    <ol className="dx-ledger dx-lib__ledger">
      {books.map((b) => {
        const date = dayMonth(b.finished_on);
        const fresh = isBookArrival(b, now);
        const reviewed = hasWrittenReview(b);
        return (
          <li key={b.slug}>
            <TLink to={`/books/${b.slug}`} className="dx-ledger__row">
              <span className={`dx-ledger__date${date ? "" : " dx-lib__nodate"}`}>
                {date ?? (
                  <>
                    <span aria-hidden="true">–</span>
                    <span className="dx-sr">Date not recorded</span>
                  </>
                )}
              </span>
              <span className="dx-ledger__name">
                {b.title}
                {reviewed && <span className="dx-lib__tag">Reviewed</span>}
                {fresh && <span className="dx-lib__tag dx-lib__tag--new">New</span>}
              </span>
              <span className="dx-ledger__by">{byline(b.authors)}</span>
              <span className="dx-ledger__score">{b.rating !== null ? <Score value={b.rating} size="s" /> : null}</span>
            </TLink>
          </li>
        );
      })}
    </ol>
  );
}
