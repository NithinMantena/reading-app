import { Component, Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Arrow, NewMark, SectionHead } from "../components/Bits";
import { Cover } from "../components/Cover";
import { BookRow, Spines } from "../components/Editorial";
import { JournalCard } from "../components/JournalCard";
import { Paper, PAPER_TONES, Sticker } from "../components/Papers";
import { Reveal } from "../components/Reveal";
import { TLink } from "../components/TLink";
import { allTimeFavourites, byline, homeReviews, isArrival, isBookArrival, pickLead, reviewsInProgress, shelfStats, shownRating, starterQuestions } from "../lib/books";
import { prefersReducedMotion } from "../lib/motion";
import { cameoRequest } from "../mini/gate";
import { forgo, reserve } from "../mini/presence";
import { useSiteState, useTitle } from "../site";
import { bookLabel, TableCover } from "../table/BookTable";
import { layTable, tableBooks, type TableLayout } from "../table/layout";
import { frontTable, frontYears, layPile, type PileSpot } from "../table/pile";
import { chance } from "../table/pack";
import { HOME_SECTION_IDS, type HomeSectionId } from "@shared/publicTypes";
import type { PublicBook, PublicSite, PublicUpNext } from "../types";

/**
 * The top of the page: the year's favourites dealt onto the table, the best of them largest.
 * Another year sweeps these off and deals its own. The book he features in the desk is always
 * dealt first, and largest, on the opening year.
 */
function FrontTable({ site, now }: { site: PublicSite; now: number }) {
  const lead = useMemo(() => pickLead(site, now), [site, now]);
  const years = useMemo(() => frontYears(site), [site]);
  const [picked, setPicked] = useState<number | null>(null);
  const opening = lead?.book.finished_year && years.includes(lead.book.finished_year) ? lead.book.finished_year : (years[0] ?? null);
  const year = picked !== null && years.includes(picked) ? picked : opening;
  const books = useMemo(() => frontTable(site, year, year === opening ? lead : null), [site, year, opening, lead]);
  const count = year === null ? 0 : site.finished.filter((b) => b.finished_year === year).length;

  const pile = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = pile.current;
    if (!el) return;
    const read = () => setSize((s) => (s && s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const spots = useMemo<PileSpot[] | null>(() => (size && size.w > 0 ? layPile(books, size.w, size.h, lead?.book.slug) : null), [books, size, lead]);

  // Dealt in from the side the new year comes from, after the old year has been swept off.
  const deal = useRef(0);
  useLayoutEffect(() => {
    const dir = deal.current;
    deal.current = 0;
    if (!dir || !pile.current || prefersReducedMotion()) return;
    const from = dir > 0 ? pile.current.clientWidth + 200 : -500;
    pile.current.querySelectorAll<HTMLElement>(".ft-dealt").forEach((el, i) => {
      el.animate([{ transform: `translate(${from}px, ${pile.current!.clientHeight * 0.3 + i * 40}px) rotate(${dir * 50}deg)` }, { transform: el.style.transform }], { duration: 620, delay: i * 65, easing: "cubic-bezier(.12,.8,.2,1)", fill: "backwards" });
    });
  }, [year]);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const choose = (next: number) => {
    if (next === year) return;
    window.clearTimeout(timer.current);
    const dir = year !== null && next < year ? 1 : -1;
    const old = pile.current?.querySelectorAll<HTMLElement>(".ft-dealt");
    if (!old?.length || prefersReducedMotion()) {
      setPicked(next);
      return;
    }
    old.forEach((el, i) => el.animate([{ transform: el.style.transform }, { transform: `translate(${dir > 0 ? -600 : window.innerWidth + 200}px, 120px) rotate(${-dir * 40}deg)` }], { duration: 300, delay: i * 22, easing: "cubic-bezier(.6,0,.9,.4)", fill: "forwards" }));
    timer.current = window.setTimeout(() => {
      deal.current = dir;
      setPicked(next);
    }, 340);
  };

  return (
    <section className="ft-deal ft-wood" aria-labelledby="nn-lead-title">
      <div className="ft-deal__left">
        <div className="nn-mast">
          <h1 id="nn-lead-title" className="ft-deal__title">
            {year === null ? (
              site.profile.name
            ) : (
              <>
                My favorites of <b>{year}</b>
              </>
            )}
          </h1>
          <span className="nn-mast__rule" aria-hidden="true" />
        </div>
        {site.profile.tagline && <p className="ft-deal__tag">{site.profile.tagline}</p>}
        {years.length > 1 && (
          <div className="ft-years" role="group" aria-label="Favorites by year">
            {years.map((y) => (
              <button key={y} type="button" aria-pressed={y === year} onClick={() => choose(y)}>
                {y}
              </button>
            ))}
          </div>
        )}
        {count > 0 && (
          <TLink className="ft-go" to={`/books?year=${year}`}>
            All {count} from {year}
          </TLink>
        )}
      </div>
      <div className="ft-pile" ref={pile}>
        {books.map((b, i) => {
          const s = spots?.[i];
          return (
            <TLink
              key={`${b.slug}-${year}`}
              to={`/books/${b.slug}`}
              morph
              className="ft-dealt"
              aria-label={bookLabel(b)}
              style={s ? { width: s.w, transform: `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) rotate(${s.rot.toFixed(2)}deg)` } : { visibility: "hidden" }}
            >
              <Cover book={b} size="L" eager decorative tilt={false} />
              <Sticker book={b} />
            </TLink>
          );
        })}
      </div>
    </section>
  );
}

/** The books on the home page's papers, and whether any of them is a review he has written. */
function paperBooks(site: PublicSite): { books: PublicBook[]; written: boolean } {
  const written = homeReviews(site).books;
  const coming = reviewsInProgress(site);
  const shown = new Set([...written, ...coming].map((b) => b.slug));
  const rated = site.finished.filter((b) => shownRating(b) !== null && b.finished_on && !shown.has(b.slug));
  return { books: [...written, ...coming, ...rated].slice(0, 5), written: written.length > 0 };
}

/**
 * The newest reviews as papers on the table. His written reviews come first (the one he chose in
 * the desk leads); then any review he has marked as coming, labelled so; then the books he rated
 * most recently, with their score and nothing said on his behalf.
 */
function ReviewPapers({ site }: { site: PublicSite }) {
  const { books, written } = useMemo(() => paperBooks(site), [site]);
  if (!books.length) return null;
  const [first, ...rest] = books;
  const tones = [PAPER_TONES[1], PAPER_TONES[0], PAPER_TONES[3], PAPER_TONES[2]];
  return (
    <section className="ft-reviews ft-wood" aria-labelledby="nn-reviews">
      <div className="ft-head">
        <h2 id="nn-reviews" className="ft-h2">
          {written ? "Recent reviews" : "Reviews and ratings"}
        </h2>
        <TLink className="ft-go" to="/reviews">
          All reviews
        </TLink>
      </div>
      <div className="ft-reviews__grid">
        <Paper book={first} kind="picture" tone={{ bg: "#fff" }} className="ft-paper--lead" lead />
        {rest.length > 0 && (
          <div className="ft-reviews__rest">
            {rest.map((b, i) => (
              <Paper key={b.slug} book={b} kind={i === 0 || i === 3 ? "picture" : "score"} tone={tones[i]} style={{ "--t": `${[2, -1.6, -2.2, 1.4][i]}deg` } as CSSProperties} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** The whole table seen from above: a picture of the Books page that opens it. */
function TableTeaser({ site }: { site: PublicSite }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState<{ layout: TableLayout; z: number } | null>(null);
  const total = site.finished.length + site.reading_now.length;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const draw = () => setSeen({ layout: layTable(tableBooks(site), { by: "all" }, window.innerWidth > window.innerHeight), z: Math.max(el.clientWidth / 2500, 0.2) });
    if (typeof IntersectionObserver === "undefined") {
      draw();
      return;
    }
    // Laid out only when it is nearly in view: it is a good deal of arithmetic for a glance.
    const watch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        watch.disconnect();
        draw();
      },
      { rootMargin: "700px" },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, [site]);
  if (total < 8) return null;
  const b = seen?.layout.bounds;
  return (
    <section aria-labelledby="nn-year">
      <TLink className="ft-top" to="/books">
        <span className="ft-head">
          <span id="nn-year" className="ft-h2" role="heading" aria-level={2}>
            The whole table
          </span>
          <span className="ft-go">Push all {total} books around</span>
        </span>
        <span className="ft-top__view" ref={ref} aria-hidden="true">
          {seen && b && (
            <span className="ft-top__world" style={{ transform: `scale(${seen.z.toFixed(3)}) rotate(-6deg)` }}>
              <span className="bt-board" style={{ left: b.x0, top: 120, width: b.x1 - b.x0, height: b.y1 - b.y0 }} />
              {seen.layout.places.map(({ o, x, y }) => (
                <span key={o.id} className="ft-top__book" style={{ width: o.w, height: o.cover * 1.5, transform: `translate(${(x - o.w / 2).toFixed(0)}px, ${(y - o.h / 2 - b.y0 + 120).toFixed(0)}px) rotate(${o.rot.toFixed(1)}deg)` }}>
                  <TableCover item={{ ...o, cover: Math.min(o.cover, 200) }} />
                </span>
              ))}
            </span>
          )}
        </span>
      </TLink>
    </section>
  );
}

/** His favourites of all time, on red. */
function AllTime({ books }: { books: PublicBook[] }) {
  if (!books.length) return null;
  return (
    <section className="ft-alltime" aria-labelledby="nn-alltime">
      <h2 id="nn-alltime" className="ft-h2">
        Favorites of all time
      </h2>
      <ul className={`ft-alltime__list ft-alltime__list--${books.length}`}>
        {books.map((b) => (
          <li key={b.slug}>
            <TLink to={`/books/${b.slug}`} morph>
              <span className="ft-alltime__cover">
                <Cover book={b} size="L" decorative tilt={false} />
                <Sticker book={b} />
              </span>
              <b>{b.title}</b>
              <span className="ft-alltime__by">{[byline(b.authors), b.finished_year].filter(Boolean).join(", ")}</span>
            </TLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReadingNow({ books }: { books: PublicBook[] }) {
  if (!books.length) return null;
  return (
    <section className="ft-now ft-wood" aria-labelledby="nn-now">
      <h2 id="nn-now" className="ft-h2">
        Reading now
      </h2>
      <ul>
        {books.map((b) => (
          <li key={b.slug}>
            <TLink to={`/books/${b.slug}`} morph aria-label={bookLabel(b)} style={{ transform: `rotate(${((chance(b.slug) - 0.5) * 7).toFixed(1)}deg)` }}>
              <span className="bt-ribbon" />
              <Cover book={b} decorative tilt={false} />
            </TLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The next three books, in order; the rest are a press away. */
function UpNext({ books, now }: { books: PublicUpNext[]; now: number }) {
  if (!books.length) return null;
  return (
    <section className="ft-next" aria-labelledby="nn-next">
      <div className="ft-head">
        <h2 id="nn-next" className="ft-h2">
          Up next
        </h2>
        <TLink className="ft-go" to="/up-next">
          {books.length === 10 ? "All ten" : books.length > 3 ? `All ${books.length}` : "The list"}
        </TLink>
      </div>
      <ol>
        {books.slice(0, 3).map((b) => (
          <li key={b.slug}>
            <TLink to={`/up-next/${b.slug}`} morph>
              <span className="ft-next__num">
                <span className="nn-sr">Number </span>
                {b.rank}
              </span>
              <span className="ft-next__cover">
                <Cover book={b} decorative tilt={false} />
              </span>
              <span>
                <b>{b.title}</b>
                {byline(b.authors)}
                {isArrival(b.added_at, now, 14) && <span className="ft-next__new">New on the list</span>}
              </span>
            </TLink>
          </li>
        ))}
      </ol>
    </section>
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
  const allTime = useMemo(() => allTimeFavourites(site.finished), [site]);
  const { recent, rest } = useMemo(() => {
    // Everything not already shown above runs on quietly.
    const lead = pickLead(site, now);
    const front = frontTable(site, lead?.book.finished_year ?? frontYears(site)[0] ?? null, lead);
    const shown = new Set([...front, ...paperBooks(site).books, ...allTime].map((b) => b.slug));
    const quiet = site.finished.filter((b) => !shown.has(b.slug));
    return { recent: quiet.slice(0, 8), rest: quiet.slice(8, 30) };
  }, [site, now, allTime]);
  // The sections below the front table, in the order he set in the desk (every one, by default).
  const order = site.home?.sections ?? HOME_SECTION_IDS;
  const parts: Record<HomeSectionId, ReactNode> = {
    reviews: <ReviewPapers site={site} />,
    // The year's favourites are the front table itself, so this place shows the whole table.
    year: <TableTeaser site={site} />,
    alltime: <AllTime books={allTime} />,
    nightstand: (site.reading_now.length > 0 || site.up_next.length > 0) && (
      <div id="nn-nightstand">
        <ReadingNow books={site.reading_now} />
        <UpNext books={site.up_next} now={now} />
      </div>
    ),
    recent: <Recent books={recent} rest={rest} total={site.finished.length} now={now} />,
    journal: <JournalTeaser site={site} />,
    stats: <Stats site={site} />,
    ask: site.ai_enabled && <AskInvite site={site} />,
  };
  const empty = !site.finished.length && !site.reading_now.length && !site.up_next.length && !site.journal.length;

  return (
    <div className="ft-home">
      <FrontTable site={site} now={now} />
      {empty && (
        <div className="nn-wrap nn-state">
          <p className="nn-state__text">The shelves are still being set up. Books will appear here as they are finished.</p>
        </div>
      )}
      {order.map((id) => (
        <Fragment key={id}>{parts[id]}</Fragment>
      ))}
      <LazyMini load={loadCameo} rank={0} />
    </div>
  );
}
