import { useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import type { RecommendationEntry } from "../lib/types";
import { authorsText, fmtDate, fmtMinutes, hostOf } from "../lib/format";
import { useRealtime } from "../lib/useRealtime";
import { useAuth } from "../auth/AuthProvider";
import { useQuery } from "../lib/cache";
import { tidyCounts } from "../desk/tidy";
import { filterBooks, queries } from "../lib/queries";
import { AccessBadge, Badge, Empty } from "../components/ui";
import { publicHome } from "../desk/publicLinks";
import { reviewQueue, reviewState } from "../desk/publicView";
import { BookPublicLink, usePublicView } from "../desk/usePublicView";
import { RankTodoCard } from "../desk/RankTodoCard";
import { useRankTodo } from "../desk/rankTodo";

export function Home() {
  const { settings } = useAuth();
  const { books, view: pub } = usePublicView({ journal: true });
  const recs = useQuery(queries.recommendations.key, queries.recommendations.fetch);
  const readings = useQuery(queries.readings.key, queries.readings.fetch);
  const toRank = useRankTodo();

  const refresh = useCallback(() => { void books.refresh(); void recs.refresh(); void readings.refresh(); void toRank.refresh(); }, [books.refresh, recs.refresh, readings.refresh, toRank.refresh]);
  const tables = useMemo(() => ["books", "reading_sessions", "recommendation_batches", "reading_items"], []);
  useRealtime(tables, refresh, 60000);

  const reading = useMemo(
    () => (books.data ? filterBooks(books.data.items, { status: "reading", sort: "updated", asc: false }).slice(0, 6) : null),
    [books.data],
  );
  // Drafts first, then the most recent finishes that still show "No review yet" to visitors.
  const toReview = useMemo(
    () => (books.data ? reviewQueue(books.data.items).filter((b) => reviewState(b) !== "published" && !b.public_hidden) : null),
    [books.data],
  );
  const featuredCount = books.data ? books.data.items.filter((b) => b.favorite && b.library_status === "finished" && !b.archived_at && !b.public_hidden).length : null;
  const tidy = useMemo(() => (books.data ? tidyCounts(books.data.items) : null), [books.data]);
  const shelves = recs.data?.shelves ?? null;
  const queueCount = readings.data ? readings.data.items.filter((r) => r.queue_status === "saved").length : null;

  const daily = shelves?.find((s) => s.horizon === "daily");
  const dailyEntries = daily?.entries.filter((e) => e.state !== "dismissed") ?? [];
  // The deeper read references an existing recommendation; it never consumes an extra slot.
  const deeper: RecommendationEntry | undefined =
    shelves?.find((s) => s.horizon === "monthly")?.entries.find((e) => e.state === "active") ??
    shelves?.find((s) => s.horizon === "weekly")?.entries.find((e) => e.state === "active");

  const greeting = (() => {
    const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: settings?.time_zone }).format(new Date()));
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  })();

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{greeting}</h1>
          <p>{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", timeZone: settings?.time_zone })}</p>
        </div>
        <div className="row">
          <Link className="btn" to="/desk/library?add=1">+ Book</Link>
          <Link className="btn" to="/desk/queue?add=1">+ Article</Link>
        </div>
      </div>

      <RankTodoCard todo={toRank.data} />

      <div className="half-label"><h2>My reading</h2><span className="small muted">Books, articles and what to read next</span></div>
      <div className="hero">
        <section className="section">
          <div className="section-head">
            <h2>Today's readings</h2>
            {daily && <span className="small muted">Published {daily.window.label}</span>}
          </div>
          {shelves === null ? <p className="muted">Loading…</p> : dailyEntries.length === 0 ? (
            <Empty title={daily?.activeJob ? "Today's edition is being prepared" : "No daily edition yet"}>
              <Link to="/desk/discover">Open Discover</Link> to generate editions or review earlier ones.
            </Empty>
          ) : (
            <div className="stack">
              {dailyEntries.map((e) => (
                <article key={e.id} className="card rec-card" style={{ padding: "0.8rem 1rem" }}>
                  <div className="spread" style={{ alignItems: "flex-start" }}>
                    <div>
                      <div className="title" style={{ fontSize: "1rem" }}>
                        {e.reading.canonical_url ? <a href={e.reading.canonical_url} target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>{e.reading.title}</a> : e.reading.title}
                      </div>
                      <div className="meta">
                        <span>{e.reading.publisher ?? hostOf(e.reading.canonical_url)}</span>
                        {e.reading.duration_minutes ? <span>{fmtMinutes(e.reading.duration_minutes)}</span> : null}
                        {e.is_surprise && <Badge tone="accent">Outside your usual reading</Badge>}
                      </div>
                    </div>
                    <AccessBadge access={e.reading.access_class} />
                  </div>
                  {e.why_matters && <div className="small muted">{e.why_matters}</div>}
                </article>
              ))}
              <Link to="/desk/discover" className="small">All shelves →</Link>
            </div>
          )}
        </section>

        <aside className="stack">
          <section className="card">
            <h3>Continue reading</h3>
            {reading === null ? <p className="muted small">Loading…</p> : reading.length === 0 ? (
              <p className="muted small">Nothing in progress. <Link to="/desk/wishlist">Pick something from your wishlist.</Link></p>
            ) : reading.map((b) => (
              <div key={b.id} className="continue-item">
                <Link to={`/desk/library/${b.id}`} tabIndex={-1} aria-hidden>
                  {b.cover_url ? <img className="cover-sm" src={b.cover_url} alt="" /> : <div className="cover-sm" />}
                </Link>
                <div className="continue-text">
                  <Link to={`/desk/library/${b.id}`} style={{ fontWeight: 600, lineHeight: 1.25, color: "var(--ink)" }}>{b.title}</Link>
                  <div className="small muted">{authorsText(b.authors, b.author_unknown)}{b.started_on ? ` · since ${fmtDate(b.started_on)}` : ""}</div>
                  <BookPublicLink place={pub?.books.get(b.id)} />
                </div>
              </div>
            ))}
          </section>

          <section className="card">
            <h3>Rank my books</h3>
            <p className="small muted" style={{ margin: 0 }}>
              {toRank.data?.started && toRank.data.waiting.length === 0
                ? `All ${toRank.data.ranked} finished books have their place. Fine-tune the order or check the scores.`
                : "Put your finished books in order by picking between two at a time; each book’s score comes from where it lands."}{" "}
              <Link to="/desk/rank">Rank my books</Link>
            </p>
          </section>

          {tidy && (tidy.cover > 0 || tidy.topics > 0) && (
            <section className="card">
              <h3>Library details</h3>
              <p className="small muted" style={{ margin: 0 }}>
                {tidy.cover > 0 ? `${tidy.cover} ${tidy.cover === 1 ? "book has" : "books have"} no cover` : ""}
                {tidy.cover > 0 && tidy.topics > 0 ? " and " : ""}
                {tidy.topics > 0 ? `${tidy.topics} no topics` : ""}. <Link to="/desk/tidy">Tidy details</Link>
              </p>
            </section>
          )}

          {deeper && (
            <section className="card">
              <h3>A deeper read</h3>
              <div className="rec-card">
                <div className="title" style={{ fontSize: "1rem" }}>
                  <a href={deeper.reading.canonical_url ?? "#"} target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>{deeper.reading.title}</a>
                </div>
                <div className="meta"><span>{deeper.reading.publisher ?? hostOf(deeper.reading.canonical_url)}</span>{deeper.reading.duration_minutes ? <span>{fmtMinutes(deeper.reading.duration_minutes)}</span> : null}</div>
                {deeper.why_matters && <div className="small muted">{deeper.why_matters}</div>}
              </div>
            </section>
          )}

          <section className="card">
            <h3>Articles</h3>
            <p className="small muted" style={{ margin: 0 }}>{queueCount === null ? "…" : `${queueCount} saved ${queueCount === 1 ? "article" : "articles"} waiting.`} <Link to="/desk/queue">Open Articles</Link></p>
          </section>
        </aside>
      </div>

      <section className="public-half" aria-labelledby="home-public">
        <div className="half-label public">
          <h2 id="home-public">Public site</h2>
          <span className="row small">
            <Link className="btn sm primary" to="/desk/public">Edit the public site</Link>
            <a href={publicHome} target="_blank" rel="noreferrer">View public site ↗</a>
          </span>
        </div>
        <div className="pub-stats" role="list" aria-label="On the public site now">
          {[
            { n: pub?.site.finished.length, l: "Finished books shown", to: "/desk/public/reviews" },
            { n: pub?.site.reading_now.length, l: "Reading now", to: "/desk/public" },
            { n: pub ? `${pub.site.up_next.length}/10` : undefined, l: "Up next", to: "/desk/public" },
            { n: pub?.site.stats.reviews_count, l: "Reviews published", to: "/desk/public/reviews" },
            { n: pub?.site.journal.length, l: "Journal entries", to: "/desk/journal" },
            { n: featuredCount ?? undefined, l: "Featured", to: "/desk/public" },
          ].map((x) => (
            <Link key={x.l} to={x.to} className="pub-stat" role="listitem">
              <span className="pub-stat-n">{x.n ?? "…"}</span>
              <span className="pub-stat-l">{x.l}</span>
            </Link>
          ))}
        </div>
        <div className="hero">
          <section className="card">
            <div className="section-head"><h3 style={{ margin: 0 }}>Reviews to write</h3><Link className="small" to="/desk/public/reviews">All reviews</Link></div>
            {toReview === null ? <p className="muted small">Loading…</p> : toReview.length === 0 ? (
              <p className="muted small">Every finished book has a published review.</p>
            ) : (
              <>
                <p className="small muted" style={{ marginTop: 0 }}>{toReview.length} finished {toReview.length === 1 ? "book shows" : "books show"} “No review yet” on your public site. You write every review yourself.</p>
                {toReview.slice(0, 4).map((b) => (
                  <div key={b.id} className="continue-item">
                    {b.cover_url ? <img className="cover-sm" src={b.cover_url} alt="" /> : <div className="cover-sm" />}
                    <div className="continue-text">
                      <Link to={`/desk/library/${b.id}?review=1`} style={{ fontWeight: 600, lineHeight: 1.25, color: "var(--ink)" }}>{b.title}</Link>
                      <div className="small muted">{reviewState(b) === "draft" ? "Draft saved" : "Not started"}{b.finished_on ? ` · finished ${fmtDate(b.finished_on, b.finished_precision ?? "day")}` : ""}</div>
                      <BookPublicLink place={pub?.books.get(b.id)} />
                    </div>
                  </div>
                ))}
              </>
            )}
          </section>
          <section className="card">
            <h3>Quick changes</h3>
            <ul className="pub-todo">
              <li><Link to="/desk/public#se-top">Choose the featured book</Link> at the top of the home page</li>
              <li><Link to="/desk/public#se-order">Reorder the home page</Link> or hide parts of it</li>
              <li><Link to="/desk/public#se-favs">Add or remove favourites</Link></li>
              <li><Link to="/desk/public#se-next">Reorder the next ten</Link> visitors see</li>
              <li><Link to="/desk/journal/new">Write a journal entry</Link></li>
              <li><Link to="/desk/public#se-hidden">Hide or show books</Link></li>
              <li><Link to="/desk/public#se-name">Site name, tagline and visitor Ask</Link></li>
            </ul>
          </section>
        </div>
      </section>
    </>
  );
}
