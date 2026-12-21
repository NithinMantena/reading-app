// "Public site": the half of the desk that manages what visitors see on Nithin's Nightstand.
// The site editor (SiteEditor.tsx) is /desk/public; Reviews lives under it, and the Journal
// keeps its own routes (/desk/journal) but sits inside the same frame. Everything here reuses
// the same API calls as the rest of the desk. Reviews are only ever the owner's own words:
// these pages link to the editor, they never write text.
import { useMemo, useState, type ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import type { Book } from "../lib/types";
import { Badge, Empty } from "../components/ui";
import { authorsText, fmtDate, fmtRating } from "../lib/format";
import { publicHome } from "./publicLinks";
import { reviewQueue, reviewState, type PublicPlace, type ReviewState } from "./publicView";
import { BookPublicLink, usePublicView } from "./usePublicView";
const words = (s: string | null | undefined) => (s && s.trim() ? s.trim().split(/\s+/).length : 0);
const reviewHref = (id: string) => `/desk/library/${id}?review=1`;

/** Frame for every Public site page: a tinted band that says these pages change the public site. */
export function PublicShell() {
  // The editor has a live preview of its own, so it goes without the band.
  const editor = useLocation().pathname.replace(/\/$/, "") === "/desk/public";
  return (
    <div className="public-area">
      {!editor && <div className="public-band">
        <div>
          <span className="public-eyebrow">Public site</span>
          <p>Changes here show on <a href={publicHome} target="_blank" rel="noreferrer">Nithin's Nightstand</a> for every visitor. Drafts stay private until you publish.</p>
        </div>
        <a className="btn" href={publicHome} target="_blank" rel="noreferrer">View public site ↗</a>
      </div>}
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
