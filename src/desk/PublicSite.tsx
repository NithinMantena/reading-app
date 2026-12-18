// "Public site": the half of the desk that manages what visitors see on Nithin's Nightstand.
// Overview, Featured, Reviews, What shows and Settings live under /desk/public; the Journal
// keeps its own routes (/desk/journal) but sits inside the same frame. Everything here reuses
// the same API calls as the rest of the desk. Reviews are only ever the owner's own words:
// these pages link to the editor, they never write text.
import { useMemo, useState, type ReactNode } from "react";
import { Link, Outlet } from "react-router-dom";
import { api, isConflict } from "../lib/api";
import type { Book } from "../lib/types";
import { invalidate } from "../lib/cache";
import { useToast } from "../components/Toast";
import { Badge, Empty } from "../components/ui";
import { authorsText, fmtDate, fmtRating } from "../lib/format";
import { publicHome, publicJournalUrl } from "./publicLinks";
import { reviewQueue, reviewState, type PublicPlace, type ReviewState } from "./publicView";
import { BookPublicLink, JournalPublicLink, PublicLink, usePublicView } from "./usePublicView";
import { PublicSettings } from "./PublicSettings";
import { HomePicks, HomePicksSummary } from "./HomePicks";

const UP_NEXT = 10;
const words = (s: string | null | undefined) => (s && s.trim() ? s.trim().split(/\s+/).length : 0);
const reviewHref = (id: string) => `/desk/library/${id}?review=1`;

/** Frame for every Public site page: a tinted band that says these pages change the public site. */
export function PublicShell() {
  return (
    <div className="public-area">
      <div className="public-band">
        <div>
          <span className="public-eyebrow">Public site</span>
          <p>Changes here show on <a href={publicHome} target="_blank" rel="noreferrer">Nithin's Nightstand</a> for every visitor. Drafts stay private until you publish.</p>
        </div>
        <a className="btn" href={publicHome} target="_blank" rel="noreferrer">View public site ↗</a>
      </div>
      <Outlet />
    </div>
  );
}

function Cover({ book }: { book: Book }) {
  return book.cover_url ? <img className="cover-sm" src={book.cover_url} alt="" loading="lazy" /> : <span className="cover-sm" aria-hidden />;
}

function ReviewBadge({ state }: { state: ReviewState }) {
  return state === "published" ? <Badge tone="green">Review published</Badge> : state === "draft" ? <Badge tone="accent">Draft</Badge> : <Badge>No review</Badge>;
}

/** One compact book row: cover, title linking to the desk page, a meta line, and the public link. */
function BookRowItem({ book, place, meta, children }: { book: Book; place?: PublicPlace; meta?: ReactNode; children?: ReactNode }) {
  return (
    <li className="pub-row">
      <Cover book={book} />
      <div className="pub-row-main">
        <Link to={`/desk/library/${book.id}`} className="pub-row-title">{book.title}</Link>
        <div className="small muted">{meta ?? authorsText(book.authors, book.author_unknown)}</div>
      </div>
      <div className="pub-row-side">
        {children}
        <BookPublicLink place={place} />
      </div>
    </li>
  );
}

// ---------------------------------------------------------------- Overview

export function PublicOverview() {
  const { books, journal, profile, view } = usePublicView({ journal: true, profile: true });
  const all = books.data?.items ?? [];
  const byId = useMemo(() => new Map(all.map((b) => [b.id, b])), [all]);

  if (!view) return <p className="muted">Loading…</p>;
  const { site } = view;
  const idsIn = (status: PublicPlace["status"]) =>
    [...view.books.entries()].filter(([, p]) => p.status === status).map(([id, p]) => ({ book: byId.get(id)!, place: p })).filter((x) => x.book);

  // One desk row per public page (a merged duplicate shows once).
  const seen = new Set<string>();
  const finished = idsIn("finished").filter(({ place }) => (seen.has(place.slug) ? false : (seen.add(place.slug), true)));
  const reading = idsIn("reading");
  const upNext = idsIn("up_next").sort((a, b) => (a.place.rank ?? 0) - (b.place.rank ?? 0));
  const queue = reviewQueue(all);
  const drafts = queue.filter((b) => reviewState(b) === "draft");
  const unwritten = queue.filter((b) => reviewState(b) === "none" && !b.public_hidden);
  const featured = finished.filter(({ book }) => book.favorite);
  const latestReviews = finished
    .filter(({ book }) => book.review_published_at)
    .sort((a, b) => (b.book.review_published_at ?? "").localeCompare(a.book.review_published_at ?? ""))
    .slice(0, 5);
  const entries = (journal.data?.items ?? []).filter((j) => view.journal.has(j.id));
  const draftJournal = (journal.data?.items ?? []).filter((j) => !j.published_at).length;
  const hidden = all.filter((b) => b.public_hidden && ["finished", "reading", "want_to_read"].includes(b.library_status)).length;
  const askOn = profile.data ? profile.data.ai_public_enabled : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>What visitors see</h1>
          <p>{site.profile.name}: {site.profile.tagline}</p>
        </div>
      </div>

      <div className="pub-stats" role="list" aria-label="On the public site now">
        <Stat to="/desk/public/reviews" n={site.finished.length} label="Finished books shown" />
        <Stat to="/desk/public/shows" n={site.reading_now.length} label="Reading now" />
        <Stat to="/desk/public/shows" n={`${site.up_next.length}/${UP_NEXT}`} label="Up next" />
        <Stat to="/desk/public/reviews" n={site.stats.reviews_count} label="Reviews published" />
        <Stat to="/desk/journal" n={site.journal.length} label="Journal entries published" />
        <Stat to="/desk/public/featured" n={featured.length} label="Featured books" />
      </div>

      <div className="hero">
        <div className="stack">
          <section className="card">
            <h3>Needs you</h3>
            <ul className="pub-todo">
              <li>
                {unwritten.length + drafts.length === 0 ? "Every finished book has a published review." : (
                  <><b>{unwritten.length + drafts.length}</b> finished {unwritten.length + drafts.length === 1 ? "book has" : "books have"} no published review{drafts.length ? ` (${drafts.length} ${drafts.length === 1 ? "draft" : "drafts"} saved)` : ""}. <Link to="/desk/public/reviews">Write reviews</Link></>
                )}
              </li>
              <li>{featured.length === 0 ? <>No books are featured yet, so the Favourites shelf is empty. <Link to="/desk/public/featured">Feature books</Link></> : <><b>{featured.length}</b> featured on the Favourites shelf. <Link to="/desk/public/featured">Change</Link></>}</li>
              {draftJournal > 0 && <li><b>{draftJournal}</b> journal {draftJournal === 1 ? "draft" : "drafts"} not published. <Link to="/desk/journal">Open journal</Link></li>}
              {hidden > 0 && <li><b>{hidden}</b> {hidden === 1 ? "book is" : "books are"} hidden from visitors. <Link to="/desk/public/shows">Review hidden books</Link></li>}
            </ul>
          </section>

          <section className="card">
            <div className="section-head"><h3 style={{ margin: 0 }}>Reading now</h3><Link className="small" to="/desk/public/shows">Manage</Link></div>
            {reading.length === 0 ? <p className="small muted">Nothing shows as reading now.</p> : (
              <ul className="pub-list">{reading.map(({ book, place }) => <BookRowItem key={book.id} book={book} place={place} meta={book.started_on ? `Since ${fmtDate(book.started_on)}` : undefined} />)}</ul>
            )}
          </section>

          <section className="card">
            <div className="section-head"><h3 style={{ margin: 0 }}>Up next, as visitors see it</h3><Link className="small" to="/desk/wishlist">Reorder in Wishlist</Link></div>
            {upNext.length === 0 ? <p className="small muted">Your wishlist is empty, so the public site shows no up-next list.</p> : (
              <ol className="pub-list">{upNext.map(({ book, place }) => <BookRowItem key={book.id} book={book} place={place} meta={`#${place.rank} · ${authorsText(book.authors, book.author_unknown)}`} />)}</ol>
            )}
          </section>
        </div>

        <aside className="stack">
          <section className="card">
            <h3>On the public home now</h3>
            <ul className="pub-home-list small">
              <li><b>Header:</b> {site.profile.name}, “{site.profile.tagline}”</li>
              <HomePicksSummary />
              <li><b>Reading now:</b> {site.reading_now.length ? site.reading_now.map((b) => b.title).join(", ") : "empty"}</li>
              <li><b>Recently finished and reviewed:</b> {site.finished.length} books, {site.stats.reviews_count} with reviews</li>
              <li><b>Favourites:</b> {featured.length ? `${featured.length} featured` : "none featured"}</li>
              <li><b>The next ten:</b> {site.up_next.length} from your wishlist</li>
              <li><b>Journal:</b> {site.journal.length ? `latest “${site.journal[0].title}”` : "nothing published"}</li>
              <li><b>Ask box:</b> {askOn === null ? "…" : askOn ? "on" : "off"} (<Link to="/desk/public/settings">settings</Link>)</li>
            </ul>
            <PublicLink href={publicHome} label="View public site" />
          </section>

          <section className="card">
            <div className="section-head"><h3 style={{ margin: 0 }}>Latest reviews</h3><Link className="small" to="/desk/public/reviews">All reviews</Link></div>
            {latestReviews.length === 0 ? <p className="small muted">No reviews published yet.</p> : (
              <ul className="pub-list">{latestReviews.map(({ book, place }) => <BookRowItem key={book.id} book={book} place={place} meta={`Published ${fmtDate(book.review_published_at)}`} />)}</ul>
            )}
          </section>

          <section className="card">
            <div className="section-head"><h3 style={{ margin: 0 }}>Journal</h3><Link className="small" to="/desk/journal/new">New entry</Link></div>
            {entries.length === 0 ? <p className="small muted">No published entries. <Link to="/desk/journal">Open journal</Link></p> : (
              <ul className="pub-list">
                {entries.slice(0, 5).map((e) => (
                  <li key={e.id} className="pub-row">
                    <div className="pub-row-main">
                      <Link to={`/desk/journal/${e.id}`} className="pub-row-title">{e.title || "Untitled"}</Link>
                      <div className="small muted">Published {fmtDate(e.published_at)}</div>
                    </div>
                    <div className="pub-row-side"><JournalPublicLink slug={view.journal.get(e.id)} /></div>
                  </li>
                ))}
              </ul>
            )}
            {entries.length > 0 && <PublicLink href={publicJournalUrl} label="Public journal" />}
          </section>
        </aside>
      </div>
    </>
  );
}

function Stat({ n, label, to }: { n: number | string; label: string; to: string }) {
  return (
    <Link to={to} className="pub-stat" role="listitem">
      <span className="pub-stat-n">{n}</span>
      <span className="pub-stat-l">{label}</span>
    </Link>
  );
}

// ---------------------------------------------------------------- Featured

type FeatFilter = "all" | "featured" | "not";
type FeatSort = "rating" | "finished" | "title";

export function PublicFeatured() {
  const toast = useToast();
  const { books, view } = usePublicView();
  const [filter, setFilter] = useState<FeatFilter>("all");
  const [sort, setSort] = useState<FeatSort>("rating");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const finished = useMemo(() => (books.data?.items ?? []).filter((b) => b.library_status === "finished" && !b.archived_at), [books.data]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return finished
      .filter((b) => (filter === "featured" ? b.favorite : filter === "not" ? !b.favorite : true))
      .filter((b) => !needle || b.title.toLowerCase().includes(needle) || b.authors.some((a) => a.toLowerCase().includes(needle)))
      .sort((a, b) =>
        sort === "title" ? a.title.localeCompare(b.title)
          : sort === "finished" ? (b.finished_on ?? "").localeCompare(a.finished_on ?? "")
            : (b.rating ?? -1) - (a.rating ?? -1) || (b.finished_on ?? "").localeCompare(a.finished_on ?? ""));
  }, [finished, filter, sort, q]);
  const count = finished.filter((b) => b.favorite).length;

  const toggle = async (b: Book, on: boolean) => {
    setBusy((s) => new Set(s).add(b.id));
    try {
      await api.books.patch(b.id, { favorite: on, version: b.version });
      invalidate("books");
      await books.refresh();
    } catch (e) {
      toast.fail(e);
      if (isConflict(e)) invalidate("books");
    } finally {
      setBusy((s) => { const n = new Set(s); n.delete(b.id); return n; });
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Featured</h1>
          <p>Choose what leads the public home page, and which books fill its Favourites shelf.</p>
        </div>
      </div>
      <HomePicks />
      <h2 className="feat-shelf-h">Favourites shelf</h2>
      <p className="small muted">{count} of {finished.length} finished books are featured on the Favourites shelf.</p>
      <div className="spread" style={{ marginBottom: "1rem" }}>
        <input type="search" placeholder="Search title or author" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 300 }} aria-label="Search finished books" />
        <div className="row">
          <div className="btn-group" role="group" aria-label="Show">
            {([["all", `All (${finished.length})`], ["featured", `Featured (${count})`], ["not", "Not featured"]] as const).map(([k, l]) => (
              <button key={k} className={`btn sm ${filter === k ? "on" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>
          <label className="small muted" htmlFor="feat-sort">Sort</label>
          <select id="feat-sort" value={sort} onChange={(e) => setSort(e.target.value as FeatSort)} style={{ width: "auto" }}>
            <option value="rating">Rating</option>
            <option value="finished">Finish date</option>
            <option value="title">Title</option>
          </select>
        </div>
      </div>
      {!books.data ? <p className="muted">Loading…</p> : list.length === 0 ? (
        <Empty title={filter === "featured" ? "No featured books yet" : "No finished books match"}>Tick “Featured” on a finished book to put it on the Favourites shelf.</Empty>
      ) : (
        <ul className="pub-list card">
          {list.map((b) => (
            <BookRowItem key={b.id} book={b} place={view?.books.get(b.id)}
              meta={<>{b.rating !== null && b.rating !== undefined ? `${fmtRating(b.rating)}/10` : "Unrated"}{b.finished_on ? ` · finished ${fmtDate(b.finished_on, b.finished_precision ?? "day")}` : ""}</>}>
              {b.public_hidden && <Badge tone="amber">Hidden</Badge>}
              <ReviewBadge state={reviewState(b)} />
              <label className="row pub-toggle">
                <input type="checkbox" checked={Boolean(b.favorite)} disabled={busy.has(b.id)} onChange={(e) => void toggle(b, e.target.checked)} />
                Featured
              </label>
            </BookRowItem>
          ))}
        </ul>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Reviews

type RevFilter = "todo" | "draft" | "none" | "published" | "all";

export function PublicReviews() {
  const { books, view } = usePublicView();
  const [filter, setFilter] = useState<RevFilter>("todo");
  const queue = useMemo(() => reviewQueue(books.data?.items ?? []), [books.data]);
  const counts = useMemo(() => {
    const c = { draft: 0, none: 0, published: 0 };
    for (const b of queue) c[reviewState(b)]++;
    return c;
  }, [queue]);
  const list = queue.filter((b) => {
    const s = reviewState(b);
    return filter === "all" ? true : filter === "todo" ? s !== "published" : s === filter;
  });
  const tabs: { k: RevFilter; label: string }[] = [
    { k: "todo", label: `To write (${counts.draft + counts.none})` },
    { k: "draft", label: `Drafts (${counts.draft})` },
    { k: "none", label: `Not started (${counts.none})` },
    { k: "published", label: `Published (${counts.published})` },
    { k: "all", label: `All (${queue.length})` },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Reviews</h1>
          <p>Every finished book and where its public review stands. Drafts and recent finishes come first. Reviews are only ever your own words.</p>
        </div>
      </div>
      <div className="tabs" role="group" aria-label="Show">
        {tabs.map((t) => <button key={t.k} type="button" aria-pressed={filter === t.k} className={filter === t.k ? "on" : ""} onClick={() => setFilter(t.k)}>{t.label}</button>)}
      </div>
      {!books.data ? <p className="muted">Loading…</p> : list.length === 0 ? (
        <Empty title={filter === "todo" ? "Every finished book has a published review" : "Nothing here"} />
      ) : (
        <ul className="pub-list card">
          {list.map((b) => {
            const s = reviewState(b);
            const n = words(b.review);
            return (
              <BookRowItem key={b.id} book={b} place={view?.books.get(b.id)}
                meta={<>
                  {b.finished_on ? `Finished ${fmtDate(b.finished_on, b.finished_precision ?? "day")}` : "Finish date unknown"}
                  {b.rating !== null && b.rating !== undefined ? ` · ${fmtRating(b.rating)}/10` : ""}
                  {s === "published" ? ` · published ${fmtDate(b.review_published_at)}` : ""}
                  {s !== "none" && n > 0 ? ` · ${n} words` : ""}
                </>}>
                {b.public_hidden && <Badge tone="amber">Hidden</Badge>}
                <ReviewBadge state={s} />
                <Link className={`btn sm ${s === "published" ? "ghost" : ""}`} to={reviewHref(b.id)}>
                  {s === "published" ? "Edit review" : s === "draft" ? "Continue draft" : "Write review"}
                </Link>
              </BookRowItem>
            );
          })}
        </ul>
      )}
    </>
  );
}

// ---------------------------------------------------------------- What shows

export function PublicShows() {
  const toast = useToast();
  const { books, profile, view } = usePublicView({ profile: true });
  const [busy, setBusy] = useState<string | null>(null);
  const all = books.data?.items ?? [];

  const setHidden = async (b: Book, hidden: boolean) => {
    setBusy(b.id);
    try {
      await api.books.patch(b.id, { public_hidden: hidden, version: b.version });
      invalidate("books");
      await books.refresh();
      toast.notify(hidden ? `${b.title} is hidden from visitors` : `${b.title} shows on the public site again`);
    } catch (e) {
      toast.fail(e);
      if (isConflict(e)) invalidate("books");
    } finally {
      setBusy(null);
    }
  };

  if (!view) return <p className="muted">Loading…</p>;
  const placed = (status: PublicPlace["status"]) =>
    all.filter((b) => view.books.get(b.id)?.status === status).map((b) => ({ book: b, place: view.books.get(b.id)! }));
  const reading = placed("reading");
  const upNext = placed("up_next").sort((a, b) => (a.place.rank ?? 0) - (b.place.rank ?? 0));
  const hidden = all.filter((b) => b.public_hidden && !b.archived_at && ["finished", "reading", "want_to_read"].includes(b.library_status));
  const STATUS: Record<string, string> = { finished: "Finished", reading: "Reading", want_to_read: "Wishlist" };
  const hideBtn = (b: Book) => <button className="btn ghost sm" disabled={busy === b.id} onClick={() => void setHidden(b, true)}>Hide</button>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>What shows</h1>
          <p>Finished books, books you are reading and the first {UP_NEXT} wishlist books appear on the public site unless you hide them. Hiding never deletes anything.</p>
        </div>
      </div>

      <div className="hero">
        <div className="stack">
          <section className="card">
            <div className="section-head"><h3 style={{ margin: 0 }}>The next ten, as visitors see it</h3><Link className="btn sm" to="/desk/wishlist">Reorder in Wishlist</Link></div>
            {upNext.length === 0 ? <p className="small muted">No wishlist books are showing.</p> : (
              <ol className="pub-list">{upNext.map(({ book, place }) => <BookRowItem key={book.id} book={book} place={place} meta={`#${place.rank} · ${authorsText(book.authors, book.author_unknown)}`}>{hideBtn(book)}</BookRowItem>)}</ol>
            )}
          </section>
          <section className="card">
            <h3>Reading now ({reading.length})</h3>
            {reading.length === 0 ? <p className="small muted">Nothing shows as reading now.</p> : (
              <ul className="pub-list">{reading.map(({ book, place }) => <BookRowItem key={book.id} book={book} place={place}>{hideBtn(book)}</BookRowItem>)}</ul>
            )}
          </section>
        </div>
        <aside className="stack">
          <section className="card">
            <h3>Hidden from visitors ({hidden.length})</h3>
            {hidden.length === 0 ? <p className="small muted">No books are hidden.</p> : (
              <ul className="pub-list">
                {hidden.map((b) => (
                  <BookRowItem key={b.id} book={b} meta={STATUS[b.library_status]}>
                    <button className="btn sm" disabled={busy === b.id} onClick={() => void setHidden(b, false)}>Show</button>
                  </BookRowItem>
                ))}
              </ul>
            )}
            <p className="small muted" style={{ marginBottom: 0 }}>Finished books can also be hidden from their own page, under “On my public page”.</p>
          </section>
          <section className="card">
            <h3>Visitor Ask</h3>
            <p className="small" style={{ marginTop: 0 }}>
              {!profile.data ? "…" : profile.data.ai_public_enabled ? <><Badge tone="green">On</Badge> Visitors can ask about your published books.</> : <><Badge>Off</Badge> Visitors don't see the Ask box.</>}
            </p>
            <Link className="small" to="/desk/public/settings">Change in Settings</Link>
          </section>
        </aside>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Settings

export function PublicSettingsPage() {
  const toast = useToast();
  const { profile } = usePublicView({ profile: true });
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Site settings</h1>
          <p>The name and tagline at the top of the public site, and whether visitors can use Ask.</p>
        </div>
      </div>
      <div className="narrow-col">
        {profile.data ? (
          <PublicSettings initial={profile.data} onSaved={() => { void profile.refresh(); invalidate("ai:usage"); toast.notify("Saved"); }} />
        ) : profile.error ? <p className="muted">Couldn't load the site settings.</p> : <p className="muted">Loading…</p>}
        <p className="small muted">Today's AI spending, shared by your questions, visitors' questions and article searches, is on the <Link to="/desk/ask">Ask</Link> page.</p>
      </div>
    </>
  );
}

