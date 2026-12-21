import { Component, Fragment, useEffect, useMemo, useState, type ComponentType, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Arrow, NewMark, SectionHead, Topics } from "../components/Bits";
import { Book3D } from "../components/Book3D";
import { Cover } from "../components/Cover";
import { AboutBlurb, BookRow, FeatureCard, Spines } from "../components/Editorial";
import { JournalCard } from "../components/JournalCard";
import { ReviewCard } from "../components/ReviewCard";
import { Reveal } from "../components/Reveal";
import { TLink } from "../components/TLink";
import { useBookPalettes, useBookWorld, Wash } from "../components/Wash";
import { ALLTIME_AVOID, BANDS, companionWorld, spreadMotifs, spreadWorlds, worldVars } from "../lib/color";
import { byline, favouritesOfYear, allTimeFavourites, formatDate, formatRating, hasReview, isArrival, isBookArrival, isPlaceholderReview, automaticLead, homeReviews, pickLead, pluralise, reviewPath, shelfStats, starterQuestions, type LeadPick } from "../lib/books";
import { cameoRequest } from "../mini/gate";
import { forgo, reserve } from "../mini/presence";
import { useReviewDesign } from "../reviews";
import { PlaceholderNotice } from "../reviews/parts";
import { useSiteState, useTitle } from "../site";
import { HOME_SECTION_IDS, type HomeSectionId } from "@shared/publicTypes";
import type { PublicBook, PublicSite, PublicUpNext } from "../types";

function leadEyebrow(pick: LeadPick, arrival: boolean): string {
  switch (pick.reason) {
    case "chosen":
      if (pick.book.status === "reading") return "Reading now · featured";
      return arrival ? "Just finished · featured" : "Featured";
    case "best":
      return pick.year === new Date().getFullYear() ? `My best book of ${pick.year} so far` : `My best book of ${pick.year}`;
    case "reviewed":
      if (isPlaceholderReview(pick.book)) return pick.book.status === "reading" ? "Reading now · review to come" : "Review to come";
      if (pick.book.status === "reading") return "Reading now · latest review";
      return arrival ? "New review" : "Latest review";
    case "favorite":
      return arrival ? "Just finished · a favourite" : "A favourite";
    case "top":
      return arrival ? "Just finished · rated highly" : "Rated highly";
    case "finished":
      return arrival ? "Just finished" : "Most recently finished";
    case "reading":
      return "Reading now";
  }
}

/**
 * A full-bleed band of colour that sets one part of the page apart. The ground and its motif are
 * decoration on a layer of their own; the content sits in the usual column on top.
 */
function Tint({ tone, labelledBy, children }: { tone: "reviews" | "year" | "alltime"; labelledBy: string; children: ReactNode }) {
  const band = BANDS[tone];
  return (
    <section className={`nn-tint nn-tint--${tone}${band.ink === "deep" ? " nn-deep" : ""}`} aria-labelledby={labelledBy} style={{ "--t-h": band.h, "--t-s": `${band.s}%`, "--t-l": `${band.l}%` } as CSSProperties}>
      <span className="nn-tint__bg" aria-hidden="true" />
      <div className="nn-wrap nn-tint__in">{children}</div>
    </section>
  );
}

/** Arrivals that have already made their entrance during this page load: once is a delight, twice is a tic. */
const arrived = new Set<string>();

/** The masthead and the lead story: one book, given the room a front page gives its main piece. */
function Lead({ site, pick, now }: { site: PublicSite; pick: LeadPick | null; now: number }) {
  const book = pick?.book;
  const arrival = Boolean(book && isBookArrival(book, now));
  const [arriving] = useState(() => Boolean(arrival && book && !arrived.has(book.slug)));
  useEffect(() => {
    if (arrival && book) arrived.add(book.slug);
  }, [arrival, book]);
  const finished = book ? formatDate(book.finished_on, "short") : null;
  const authors = book ? byline(book.authors) : "";
  const reviewed = book ? hasReview(book) : false;
  // A book with a bespoke review design may lend the front page its motif. Loaded on the side.
  const Flourish = useReviewDesign(reviewed ? book?.slug : null).design?.LeadFlourish;
  const counts = [
    site.finished.length ? pluralise(site.finished.length, "book") + " finished" : "",
    site.reading_now.length ? `${site.reading_now.length} in progress` : "",
    site.up_next.length ? `${site.up_next.length} up next` : "",
  ].filter(Boolean);
  // The lead book colours its own band: a ground and a motif taken from its cover.
  // It is the richest ground on the page: more saturated, and deep enough that its text is darkened to match.
  const world = useBookWorld(book, { base: 84, world: { ink: "deep", rich: 10 } });
  return (
    <section className={`nn-lead${book ? " nn-deep" : ""}`} aria-labelledby="nn-lead-title" style={world.style}>
      <span className="nn-lead__ground" aria-hidden="true" />
      {book && <Wash book={book} className="nn-lead__wash" />}
      <div className="nn-wrap nn-lead__in">
        <header className="nn-mast">
          <h1 id="nn-lead-title" className="nn-mast__tagline">
            {site.profile.tagline || "Books finished, books in progress and books to come."}
          </h1>
          {counts.length > 0 && <p className="nn-mast__counts">{counts.join(" · ")}</p>}
          <span className="nn-mast__rule" aria-hidden="true" />
        </header>
        {book && pick && (
          <div className="nn-lead__story">
            <div className="nn-lead__book" data-depth="">
              <div className={`nn-lead__stage${arriving ? "" : " nn-lead__stage--lift"}`}>
                {Flourish && (
                  <span className="nn-lead__flourish" aria-hidden="true">
                    <Flourish book={book} />
                  </span>
                )}
                <Book3D book={book} to={`/books/${book.slug}`} isNew={arrival} arriving={arriving} stamp={finished ? `Finished ${finished}` : null} />
                <span className="nn-lead__sweep" aria-hidden="true" />
              </div>
            </div>
            <div className="nn-lead__text">
              <p className="nn-eyebrow nn-eyebrow--accent nn-lead__eyebrow">{leadEyebrow(pick, arrival)}</p>
              <h2 className="nn-lead__title">
                <TLink to={`/books/${book.slug}`}>{book.title}</TLink>
              </h2>
              {book.subtitle && <p className="nn-lead__subtitle">{book.subtitle}</p>}
              {authors && <p className="nn-lead__author">by {authors}</p>}
              {book.review_headline && <p className="nn-lead__headline">{book.review_headline}</p>}
              {reviewed && isPlaceholderReview(book) && <PlaceholderNotice compact className="nn-lead__placeholder" />}
              {!reviewed && <AboutBlurb text={book.description} max={280} className="nn-lead__about" />}
              <div className="nn-lead__row">
                {book.rating !== null && (
                  <p className="nn-lead__rating">
                    <span className="nn-sr">Rated </span>
                    <span className="nn-lead__rating-num">{formatRating(book.rating)}</span>
                    <span className="nn-lead__rating-of">
                      <span className="nn-sr"> </span>out of 10
                    </span>
                  </p>
                )}
                <TLink to={reviewed ? reviewPath(book.slug) : `/books/${book.slug}`} className="nn-btn">
                  {/* A placeholder is a page in progress, not a review to read. */}
                  {reviewed ? (isPlaceholderReview(book) ? "See the review page" : "Read the review") : "Open the book"}
                  <Arrow />
                </TLink>
              </div>
              <Topics topics={book.topics.slice(0, 4)} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * His reviews, set larger than anything else below the lead. Only reviews he has written: a
 * labelled placeholder is never the spotlight, and with no written review the band stays away.
 */
function ReviewsBand({ books, chosen = false }: { books: PublicBook[]; chosen?: boolean }) {
  if (!books.length) return null;
  // His pick leads the band; when it isn't also the newest review, the heading stops saying "latest".
  const newest = books.reduce((a, b) => (Date.parse(b.review_published_at ?? "") > Date.parse(a.review_published_at ?? "") ? b : a), books[0]);
  const title = chosen && newest.slug !== books[0].slug ? "Featured review" : books.length === 1 ? "The latest review" : "Latest reviews";
  return (
    <Tint tone="reviews" labelledBy="nn-reviews">
      <SectionHead id="nn-reviews" eyebrow="Reviews" title={title} more={{ to: "/reviews", label: "All reviews" }} />
      <ul className={`nn-revlist${books.length === 1 ? " nn-revlist--one" : ""}`}>
        {books.slice(0, 3).map((b, i) => (
          <ReviewCard key={b.slug} book={b} large={i === 0} index={i} />
        ))}
      </ul>
      {/* On a phone the link moves below the cards (CSS shows one or the other), which leaves the
          room beside the heading free for Mini Nithin. */}
      <p className="nn-tint__foot">
        <TLink className="nn-more" to="/reviews">
          All reviews
          <Arrow />
        </TLink>
      </p>
    </Tint>
  );
}

function Nightstand({ books }: { books: PublicBook[] }) {
  if (!books.length) return null;
  return (
    <section className="nn-band__part" aria-labelledby="nn-now">
      <div className="nn-striphead">
        <h2 id="nn-now" className="nn-striphead__title">
          On the nightstand
        </h2>
        <p className="nn-striphead__note">{books.length === 1 ? "One book in progress" : `${books.length} books in progress`}</p>
      </div>
      <ul className="nn-strip nn-strip--now">
        {books.map((b, i) => (
          <li key={b.slug} className="nn-strip__item" style={{ "--i": Math.min(i, 12) } as CSSProperties}>
            <TLink to={`/books/${b.slug}`} morph className="nn-strip__link">
              <span className="nn-strip__cover">
                <span className="nn-ribbon" aria-hidden="true" />
                <Cover book={b} decorative />
              </span>
              <span className="nn-strip__title">{b.title}</span>
            </TLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The reading queue in order, numbered, in one row. Shown high on the page and never hidden behind a scroll reveal. */
function NextTen({ books, now }: { books: PublicUpNext[]; now: number }) {
  if (!books.length) return null;
  const count = books.length;
  return (
    <section className="nn-band__part" aria-labelledby="nn-next">
      <div className="nn-striphead">
        <h2 id="nn-next" className="nn-striphead__title">
          {count === 10 ? "The next ten" : "Up next"}
        </h2>
        <p className="nn-striphead__note">In the order they are planned to be read</p>
        <TLink className="nn-more nn-striphead__more" to="/up-next">
          See the list
          <Arrow />
        </TLink>
      </div>
      <ol className="nn-strip nn-strip--next">
        {books.map((b, i) => {
          const fresh = isArrival(b.added_at, now);
          return (
            <li key={b.slug} className={`nn-strip__item${fresh ? " is-arrival" : ""}`} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
              <TLink to={`/up-next/${b.slug}`} morph className="nn-strip__link">
                <span className="nn-strip__cover">
                  <span className="nn-strip__rank" aria-hidden="true">
                    {b.rank}
                  </span>
                  <Cover book={b} decorative />
                </span>
                <span className="nn-strip__title">
                  <span className="nn-sr">Number {b.rank}: </span>
                  {b.title}
                </span>
                {fresh && <span className="nn-strip__fresh">New on the list</span>}
              </TLink>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The emphasised pieces: one large, the rest smaller and slightly askew. */
function Features({ id, tone, eyebrow, title, books, now, more, worlds = false }: { id: string; tone: "year" | "alltime"; eyebrow: string; title: string; books: PublicBook[]; now: number; more?: { to: string; label: string }; worlds?: boolean }) {
  // With worlds on, the cards are coloured together: each from its own cover, kept out of the
  // band's hue family and the one above, and clearly apart from one another. The first book gets
  // the feature panel, on a deeper two-tone ground of its own.
  const palettes = useBookPalettes(books, worlds);
  const dressed = useMemo(() => {
    if (!worlds) return null;
    const found = spreadWorlds(
      books.map((b, i) => ({ palette: palettes[i], seed: b.slug, base: i === 0 ? 82 : 90, opts: i === 0 ? { ink: "deep" as const, rich: 10 } : {} })),
      ALLTIME_AVOID,
    );
    const motifs = spreadMotifs(books.map((b) => b.slug));
    return found.map((w, i) => {
      const style: Record<string, string> = worldVars(w, books[i].slug);
      if (i === 0) {
        const second = companionWorld(w, ALLTIME_AVOID, w.l, "deep");
        style["--w2-h"] = String(second.h);
        style["--w2-l"] = `${second.l}%`;
      }
      return { style: style as CSSProperties, motif: motifs[i] };
    });
    // The palettes are compared by value: the array is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worlds, books, palettes.map((p) => `${p.h}.${p.s}`).join(",")]);
  if (!books.length) return null;
  const leans = [0, -1.1, 0.8, -0.6, 1];
  return (
    <Tint tone={tone} labelledBy={id}>
      <SectionHead id={id} eyebrow={eyebrow} title={title} more={more} />
      <ul className={`nn-features nn-features--${Math.min(books.length, 5)}${worlds ? " nn-features--panel" : ""}`}>
        {books.map((b, i) => (
          <FeatureCard key={b.slug} book={b} large={i === 0} panel={worlds && i === 0} arrival={isBookArrival(b, now)} lean={leans[i % leans.length]} world={dressed?.[i]} />
        ))}
      </ul>
    </Tint>
  );
}

/** The quiet running list, with anything new at the top marked by hand. */
function Recent({ books, rest, total, now }: { books: PublicBook[]; rest: PublicBook[]; total: number; now: number }) {
  // Whether Mini Nithin will hold up the last book; read once, so the room kept for him never moves.
  const [held] = useState(() => cameoRequest() !== null);
  if (!books.length && !rest.length) return null;
  const fresh = books.filter((b) => isBookArrival(b, now));
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-recent">
      <SectionHead id="nn-recent" eyebrow="The shelf" title="Recently finished" more={{ to: "/books", label: total > 0 ? `All ${total} books` : "Every book" }} />
      {books.length > 0 && (
        <div className="nn-ledger">
          {fresh.length > 0 && <NewMark className="nn-ledger__new" label={fresh.length === 1 ? "1 new" : `${fresh.length} new`} />}
          <ul className="nn-rows nn-rows--two">
            {books.map((b) => (
              <BookRow key={b.slug} book={b} arrival={isBookArrival(b, now)} />
            ))}
          </ul>
        </div>
      )}
      {rest.length > 0 && (
        <Reveal kind="fade" className="nn-shelfrun">
          <p className="nn-shelfrun__label">Further along the shelf</p>
          <Spines books={rest} label="More finished books" holder={held ? <LazyMini load={loadShelf} /> : undefined} />
        </Reveal>
      )}
    </section>
  );
}

function JournalTeaser({ site }: { site: PublicSite }) {
  const entries = site.journal.slice(0, 3);
  if (!entries.length) return null;
  const all = [...site.finished, ...site.reading_now];
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-journal">
      <SectionHead id="nn-journal" eyebrow="Journal" title="From the journal" more={{ to: "/journal", label: "All notes" }} />
      <ul className="nn-notes">
        {entries.map((e) => (
          <JournalCard key={e.slug} entry={e} book={all.find((b) => b.slug === e.book_slug)} />
        ))}
      </ul>
    </section>
  );
}

function Stats({ site }: { site: PublicSite }) {
  const items = useMemo(() => shelfStats(site), [site]);
  if (!items.length) return null;
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-stats">
      <h2 id="nn-stats" className="nn-sr">
        The shelf in numbers
      </h2>
      <Reveal as="dl" kind="fade" className={`nn-stats nn-stats--${items.length}`}>
        {items.map((it) => (
          <div key={it.label} className="nn-stats__item">
            <dt className="nn-stats__label">{it.label}</dt>
            <dd className="nn-stats__value">{it.value}</dd>
          </div>
        ))}
      </Reveal>
    </section>
  );
}

function AskInvite({ site }: { site: PublicSite }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const starters = useMemo(() => starterQuestions(site, 3), [site]);
  const go = (question: string) => navigate(`/ask?q=${encodeURIComponent(question)}`);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (question) go(question);
    else navigate("/ask");
  };
  return (
    <section className="nn-section nn-wrap" aria-labelledby="nn-ask">
      <Reveal kind="fade" className="nn-invite">
        <p className="nn-eyebrow nn-eyebrow--accent">Ask my library</p>
        <h2 id="nn-ask" className="nn-invite__title">
          Curious about something on these shelves?
        </h2>
        <p className="nn-invite__text">Ask a question and an AI will answer from the books, ratings and reviews published here.</p>
        <form className="nn-ask-form" onSubmit={submit}>
          <label className="nn-sr" htmlFor="nn-home-q">
            Your question
          </label>
          <input id="nn-home-q" className="nn-ask-form__input" type="text" maxLength={500} placeholder="Ask about a book, a topic, a rating…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
          <button type="submit" className="nn-btn">
            Ask
            <Arrow />
          </button>
        </form>
        {starters.length > 0 && (
          <ul className="nn-starters" aria-label="Questions to start with">
            {starters.map((s) => (
              <li key={s}>
                <button type="button" className="nn-starter" onClick={() => go(s)}>
                  {s}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Reveal>
    </section>
  );
}

/** He is decoration: if anything about him fails, the page carries on without him. */
class CameoGuard extends Component<{ children: ReactNode; onFail?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail?.();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * One of Mini Nithin's places, fetched on the side after the page has painted, and only when
 * mini/gate.ts says he should appear, so the first load is no heavier for him.
 */
function LazyMini({ load, rank }: { load: () => Promise<{ default: ComponentType }>; rank?: number }) {
  const [Part, setPart] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!cameoRequest()) return;
    // Keep his place while the code loads, so that no lesser place shows him in the meantime.
    if (rank !== undefined) reserve(rank);
    let alive = true;
    const timer = window.setTimeout(() => {
      load().then(
        (m) => {
          if (alive) setPart(() => m.default);
        },
        () => {
          // A missing chunk only costs him this place.
          if (rank !== undefined) forgo(rank);
        },
      );
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (rank !== undefined) forgo(rank);
    };
  }, [load, rank]);
  if (!Part) return null;
  return (
    <CameoGuard onFail={rank === undefined ? undefined : () => forgo(rank)}>
      <Part />
    </CameoGuard>
  );
}

/** His entrance at the top of the page (mini/HomeCameo.tsx). */
const loadCameo = () => import("../mini/HomeCameo");
/** Holding up the last book on the shelf (mini/ShelfSpot.tsx). */
const loadShelf = () => import("../mini/ShelfSpot");

export default function Home({ site }: { site: PublicSite }) {
  const { now } = useSiteState();
  useTitle(null);
  const pick = useMemo(() => pickLead(site, now), [site, now]);
  const leadSlug = pick?.book.slug;
  const { books: reviews, chosen: reviewChosen } = useMemo(() => homeReviews(site), [site]);
  // The year's favourites follow the automatic pick's year, so a chosen older lead doesn't move them.
  const autoYear = useMemo(() => automaticLead(site, now)?.book.finished_year, [site, now]);
  const year = autoYear ?? pick?.book.finished_year ?? new Date(now).getFullYear();
  const { yearFavs, allTime } = useMemo(() => {
    const shown = new Set<string>([leadSlug ?? "", ...reviews.slice(0, 3).map((b) => b.slug)]);
    const yearFavs = favouritesOfYear(site.finished, year, shown);
    for (const b of yearFavs) shown.add(b.slug);
    return { yearFavs, allTime: allTimeFavourites(site.finished, shown) };
  }, [site, year, leadSlug, reviews]);
  const { recent, rest } = useMemo(() => {
    const shown = new Set([leadSlug, ...yearFavs.map((b) => b.slug), ...allTime.map((b) => b.slug), ...reviews.slice(0, 3).map((b) => b.slug)]);
    // Everything not shown above runs on quietly.
    const quiet = site.finished.filter((b) => !shown.has(b.slug));
    return { recent: quiet.slice(0, 8), rest: quiet.slice(8, 30) };
  }, [site, yearFavs, allTime, leadSlug, reviews]);
  // The sections below the lead, in the order he set in the desk (every one, by default).
  const order = site.home?.sections ?? HOME_SECTION_IDS;
  const parts: Record<HomeSectionId, ReactNode> = {
    reviews: <ReviewsBand books={reviews} chosen={reviewChosen} />,
    year: <Features id="nn-year" tone="year" eyebrow={String(year)} title={`More favourites of ${year}`} books={yearFavs} now={now} />,
    alltime: <Features id="nn-alltime" tone="alltime" worlds eyebrow="All time" title="Favourites of all time" books={allTime} now={now} more={{ to: "/books?rating=9", label: "Highest rated" }} />,
    nightstand: (site.reading_now.length > 0 || site.up_next.length > 0) && (
      <div className="nn-band nn-band--quiet" id="nn-nightstand">
        <div className="nn-wrap nn-band__in">
          <Nightstand books={site.reading_now} />
          <NextTen books={site.up_next} now={now} />
        </div>
      </div>
    ),
    recent: <Recent books={recent} rest={rest} total={site.finished.length} now={now} />,
    journal: <JournalTeaser site={site} />,
    stats: <Stats site={site} />,
    ask: site.ai_enabled && <AskInvite site={site} />,
  };
  const empty = !site.finished.length && !site.reading_now.length && !site.up_next.length && !site.journal.length;

  return (
    <>
      <Lead site={site} pick={pick} now={now} />
      {empty && (
        <div className="nn-wrap nn-state">
          <p className="nn-state__text">The shelves are still being set up. Books will appear here as they are finished.</p>
        </div>
      )}
      {order.map((id) => <Fragment key={id}>{parts[id]}</Fragment>)}
      <LazyMini load={loadCameo} rank={0} />
    </>
  );
}
