// The top of the public home page: the featured (lead) book and the review in the review
// spotlight. Each is automatic by default (the best book of the year; the latest review) and
// can be swapped for any book on the public site. Stored in the public profile settings.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { invalidate } from "../lib/cache";
import type { PublicProfileSettings } from "../lib/types";
import { useToast } from "../components/Toast";
import { automaticLead, hasWrittenReview, writtenReviews, type LeadPick } from "../public/lib/books";
import type { PublicBook } from "../public/types";
import { publicHome } from "./publicLinks";
import { usePublicView } from "./usePublicView";

type Field = "home_lead_book_id" | "home_review_book_id";

const AUTO = "";

function autoLeadLabel(pick: LeadPick | null): string {
  if (!pick) return "Automatic (nothing to show yet)";
  if (pick.reason === "best" && pick.year) return `Automatic: best book of ${pick.year} (${pick.book.title})`;
  return `Automatic (${pick.book.title})`;
}

function byTitle(a: PublicBook, b: PublicBook) {
  return a.title.localeCompare(b.title);
}

export interface HomePickState {
  /** Book id -> public book, for books on the public site. */
  options: { reading: { id: string; book: PublicBook }[]; finished: { id: string; book: PublicBook }[]; reviews: { id: string; book: PublicBook }[] };
  autoLead: LeadPick | null;
  autoReview: PublicBook | null;
  /** The chosen ids as stored, and whether each actually shows (it may have left the site). */
  lead: { id: string | null; shows: boolean };
  review: { id: string | null; shows: boolean };
}

/** Works out the pickers' options and what shows now. Pure: exported for tests. */
export function homePickState(
  site: { finished: PublicBook[]; reading_now: PublicBook[]; home?: { lead_slug: string | null; review_slug: string | null } },
  idBySlug: Map<string, string>,
  profile: Pick<PublicProfileSettings, "home_lead_book_id" | "home_review_book_id"> | null,
  now = Date.now(),
): HomePickState {
  const withId = (book: PublicBook) => ({ id: idBySlug.get(book.slug) ?? "", book });
  const reading = site.reading_now.map(withId).filter((x) => x.id).sort((a, b) => byTitle(a.book, b.book));
  const finished = site.finished.map(withId).filter((x) => x.id).sort((a, b) => byTitle(a.book, b.book));
  const reviews = writtenReviews(site).map(withId).filter((x) => x.id);
  const leadId = profile?.home_lead_book_id ?? null;
  const reviewId = profile?.home_review_book_id ?? null;
  const slugOf = (id: string | null) => (id ? [...idBySlug].find(([, v]) => v === id)?.[0] ?? null : null);
  return {
    options: { reading, finished, reviews },
    autoLead: automaticLead(site, now),
    autoReview: reviews[0]?.book ?? null,
    lead: { id: leadId, shows: Boolean(leadId && site.home?.lead_slug && site.home.lead_slug === slugOf(leadId)) },
    review: { id: reviewId, shows: Boolean(reviewId && site.home?.review_slug && site.home.review_slug === slugOf(reviewId)) },
  };
}

export function HomePicks() {
  const toast = useToast();
  const { profile, view } = usePublicView({ profile: true });
  const [busy, setBusy] = useState<Field | null>(null);

  const state = useMemo(() => {
    if (!view || !profile.data) return null;
    const idBySlug = new Map<string, string>();
    for (const [id, place] of view.books) if (place.section === "books") idBySlug.set(place.slug, id);
    return homePickState(view.site, idBySlug, profile.data);
  }, [view, profile.data]);

  const save = async (field: Field, value: string) => {
    setBusy(field);
    try {
      await api.publicProfile.patch({ [field]: value === AUTO ? null : value });
      invalidate("ai:profile");
      await profile.refresh();
      toast.notify(value === AUTO ? "Back to automatic" : "Saved. The public site shows it within a few minutes.");
    } catch (e) {
      toast.fail(e);
    } finally {
      setBusy(null);
    }
  };

  if (profile.error) return <section className="card"><p className="muted">Couldn't load the front page settings.</p></section>;
  if (!state) return <section className="card"><p className="muted">Loading…</p></section>;

  const { options, autoLead, autoReview, lead, review } = state;
  return (
    <section className="card stack home-picks" aria-labelledby="home-picks-h">
      <div className="spread">
        <h3 id="home-picks-h">Front page</h3>
        <a className="small" href={publicHome} target="_blank" rel="noreferrer">View site ↗</a>
      </div>

      <div className="field">
        <label htmlFor="hp-lead">Featured book (top of the page)</label>
        <select id="hp-lead" value={lead.id ?? AUTO} disabled={busy !== null} onChange={(e) => void save("home_lead_book_id", e.target.value)}>
          <option value={AUTO}>{autoLeadLabel(autoLead)}</option>
          {options.reading.length > 0 && (
            <optgroup label="Reading now">
              {options.reading.map(({ id, book }) => <option key={id} value={id}>{book.title}</option>)}
            </optgroup>
          )}
          <optgroup label="Finished">
            {options.finished.map(({ id, book }) => <option key={id} value={id}>{book.title}{book.rating !== null ? ` (${book.rating})` : ""}</option>)}
          </optgroup>
        </select>
        {lead.id && !lead.shows && <span className="hint warn">That book isn't on the public site any more (hidden or archived), so the automatic pick shows instead.</span>}
        {!lead.id && <span className="hint">Automatic picks the best-rated book you finished this year.</span>}
      </div>

      <div className="field">
        <label htmlFor="hp-review">Review spotlight (just below it)</label>
        {options.reviews.length === 0 ? (
          <p className="small muted">
            No written reviews are published yet, so this section is hidden on the site. It appears once you publish one (<Link to="/desk/public/reviews">Reviews</Link>).
          </p>
        ) : (
          <>
            <select id="hp-review" value={review.id ?? AUTO} disabled={busy !== null} onChange={(e) => void save("home_review_book_id", e.target.value)}>
              <option value={AUTO}>{autoReview ? `Automatic: latest review (${autoReview.title})` : "Automatic: latest review"}</option>
              {options.reviews.map(({ id, book }) => <option key={id} value={id}>{book.title}</option>)}
            </select>
            {review.id && !review.shows && <span className="hint warn">That review isn't published on the site any more, so the latest review shows instead.</span>}
            {!review.id && <span className="hint">Automatic shows your most recently published review.</span>}
          </>
        )}
      </div>
    </section>
  );
}

/** One line for the Overview: what the top of the home page shows now. */
export function HomePicksSummary() {
  const { profile, view } = usePublicView({ profile: true });
  const state = useMemo(() => {
    if (!view || !profile.data) return null;
    const idBySlug = new Map<string, string>();
    for (const [id, place] of view.books) if (place.section === "books") idBySlug.set(place.slug, id);
    return homePickState(view.site, idBySlug, profile.data);
  }, [view, profile.data]);
  if (!state || !view) return null;
  const leadBook = state.lead.shows ? view.site.finished.concat(view.site.reading_now).find((b) => b.slug === view.site.home?.lead_slug) : state.autoLead?.book;
  const reviewBook = state.review.shows ? view.site.finished.concat(view.site.reading_now).find((b) => b.slug === view.site.home?.review_slug) : state.autoReview;
  return (
    <li>
      <b>Front page:</b> {leadBook ? <>{leadBook.title} {state.lead.shows ? "(chosen)" : "(automatic)"}</> : "nothing yet"}
      {" · review spotlight: "}
      {reviewBook && hasWrittenReview(reviewBook) ? <>{reviewBook.title} {state.review.shows ? "(chosen)" : "(automatic)"}</> : "hidden until a review is published"}
      {". "}
      <Link to="/desk/public/featured">Change</Link>
    </li>
  );
}
