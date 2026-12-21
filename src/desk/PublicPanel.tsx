// "On my public page" panel for one book. Everything typed here is the owner's own words:
// no AI drafting, no prefill. A review is only public once Publish is pressed.
import { useEffect, useState } from "react";
import { api, isConflict } from "../lib/api";
import type { Book } from "../lib/types";
import { useToast } from "../components/Toast";
import { ChipsInput } from "../components/ui";
import { fmtDate } from "../lib/format";
import { Link } from "react-router-dom";
import { openBookPreview, publicBookUrl, publicPlaceUrl } from "./publicLinks";
import { usePublicView } from "./usePublicView";
import { useDraftBackup } from "../lib/useDraftBackup";
import { useLeaveGuard } from "../lib/leaveGuard";
import { DraftRestore } from "../components/DraftRestore";

type Draft = { review_headline: string; review: string; key_ideas: string[] };
const fromBook = (b: Book): Draft => ({ review_headline: b.review_headline ?? "", review: b.review ?? "", key_ideas: b.key_ideas ?? [] });
const same = (a: Draft, b: Draft) => a.review_headline === b.review_headline && a.review === b.review && a.key_ideas.join("\u0001") === b.key_ideas.join("\u0001");

export function PublicPanel({ book, onSaved }: { book: Book; onSaved: () => Promise<unknown> | void }) {
  const toast = useToast();
  const { view } = usePublicView();
  const place = view?.books.get(book.id);
  const [draft, setDraft] = useState<Draft>(() => fromBook(book));
  const [busy, setBusy] = useState(false);
  const saved = fromBook(book);
  const dirty = !same(draft, saved);
  // Unsaved review text survives a closed tab or a wrong tap, and leaving asks first.
  const backup = useDraftBackup({ kind: "review", id: book.id, value: draft, saved, dirty, equals: same });
  useLeaveGuard(dirty);
  useEffect(() => {
    // Take server changes (from another tab, MCP or the bot) unless there are unsaved edits.
    if (!dirty) setDraft(fromBook(book));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.version]);

  const shows = book.library_status === "finished" || book.library_status === "reading" || book.library_status === "want_to_read";
  const published = Boolean(book.review_published_at);
  const hidden = Boolean(book.public_hidden);

  const patch = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    const sent = draft;
    try {
      const saved = await api.books.patch(book.id, { ...body, version: book.version });
      // The server trims what it stores. Take its copy for the fields just saved, so the panel
      // doesn't go on saying "Unsaved changes" over a trailing space, unless typing went on.
      if ("review" in body || "review_headline" in body || "key_ideas" in body) {
        setDraft((d) => (same(d, sent) ? fromBook(saved) : d));
        backup.clear();
      }
      toast.notify(done);
      await onSaved();
    } catch (e) {
      toast.fail(e);
      // Changed elsewhere: load the current version. Unsaved text in the panel is kept.
      if (isConflict(e)) await onSaved();
    } finally {
      setBusy(false);
    }
  };

  const fields = {
    review_headline: draft.review_headline.trim() || null,
    review: draft.review.trim() || null,
    key_ideas: draft.key_ideas.map((k) => k.trim()).filter(Boolean),
  };
  const words = draft.review.trim() ? draft.review.trim().split(/\s+/).length : 0;
  // A current read can have a review page too (it goes up early, as Chip War did).
  const canReview = book.library_status === "finished" || book.library_status === "reading";
  const placeholder = Boolean(book.review_placeholder);

  return (
    <section className="card public-panel" aria-labelledby="pp-head">
      <div className="section-head">
        <h2 id="pp-head" style={{ fontSize: "1.15rem" }}>On my public page</h2>
        <div className="row">
          {!shows ? <span className="badge">Not shown</span> : hidden ? <span className="badge amber">Hidden</span> : <span className="badge green">Shown</span>}
          {canReview && placeholder && <span className="badge amber">Review coming</span>}
          {canReview && (published ? <span className="badge green">Review published {fmtDate(book.review_published_at)}</span> : fields.review ? <span className="badge accent">Review draft</span> : null)}
        </div>
      </div>

      {shows ? (
        <div className="row small" style={{ marginBottom: "0.75rem" }}>
          <label className="row" style={{ gap: "0.4rem" }}>
            <input type="checkbox" checked={!hidden} disabled={busy} onChange={(e) => void patch({ public_hidden: !e.target.checked }, e.target.checked ? "Shown on your public page" : "Hidden from your public page")} />
            Show this book on the public site
          </label>
          {canReview && (
            <label className="row" style={{ gap: "0.4rem" }}>
              <input type="checkbox" checked={Boolean(book.favorite)} disabled={busy} onChange={(e) => void patch({ favorite: e.target.checked }, e.target.checked ? "Marked as a favourite" : "No longer a favourite")} />
              Favourite
            </label>
          )}
          {canReview && (
            <label className="row" style={{ gap: "0.4rem" }} title="Shows on the public site that your review of this book is on its way">
              <input type="checkbox" checked={placeholder} disabled={busy} onChange={(e) => void patch({ review_placeholder: e.target.checked }, e.target.checked ? "The public site now says your review is coming" : "Review coming turned off")} />
              Review coming
            </label>
          )}
          {!hidden && (place || (view === null && book.library_status !== "want_to_read")) && (
            <a className="public-link" href={place ? publicPlaceUrl(place) : publicBookUrl(book.title)} target="_blank" rel="noreferrer">View on public site ↗</a>
          )}
          {!hidden && view && !place && book.library_status === "want_to_read" && <span className="muted">Not in the top ten, so not on the public site yet.</span>}
          <Link to="/desk/public">Public site overview</Link>
        </div>
      ) : (
        <p className="small muted">Only finished books, books you are reading and your top ten wishlist books appear on the public site.</p>
      )}
      {book.library_status === "want_to_read" && <p className="small muted" style={{ marginTop: "-0.4rem" }}>Wishlist books show only while they are in your top ten. Set the order on the Wishlist page.</p>}

      {canReview && placeholder && (
        <p className="small" style={{ margin: "0 0 0.75rem" }}>
          Review coming is on: the public site gives this book a review page that says your review is on its way, and shows none of the
          text below until you publish it. Publishing your review turns Review coming off.
        </p>
      )}
      {canReview && (
        <div className="stack">
          <DraftRestore offer={backup.offer} what="review" floating onDiscard={backup.dismiss}
            onRestore={() => {
              const v = backup.accept();
              if (!v) return;
              setDraft(v);
              document.getElementById("pp-review")?.scrollIntoView({ block: "center", behavior: "smooth" });
            }} />
          <div className="field">
            <label htmlFor="pp-headline">Headline</label>
            <input id="pp-headline" type="text" maxLength={300} value={draft.review_headline} placeholder="One line on what this book is to you"
              onChange={(e) => setDraft({ ...draft, review_headline: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="pp-review">My review</label>
            <textarea id="pp-review" rows={10} maxLength={20000} value={draft.review}
              placeholder="Written by you. Blank lines start new paragraphs."
              onChange={(e) => setDraft({ ...draft, review: e.target.value })} />
            <span className="hint">{words} {words === 1 ? "word" : "words"}. The AI never writes or edits reviews.</span>
          </div>
          <div className="field">
            <span className="label">Key ideas (optional, up to 12)</span>
            <ChipsInput values={draft.key_ideas} onChange={(key_ideas) => setDraft({ ...draft, key_ideas: key_ideas.slice(0, 12) })} placeholder="Type an idea and press Enter" />
          </div>
          <div className="row">
            <button className="btn" disabled={busy || !dirty} onClick={() => void patch(fields, published ? "Saved. The public page shows the new text." : "Draft saved. It is not public yet.")}>
              {published ? "Save changes" : "Save draft"}
            </button>
            {!published && (
              <button className="btn primary" disabled={busy || !fields.review} onClick={() => void patch({ ...fields, review_published: true }, "Review published")}>
                Publish review
              </button>
            )}
            {published && (
              <button className="btn ghost" disabled={busy} onClick={() => void patch({ review_published: false }, "Review taken off the public page")}>
                Unpublish
              </button>
            )}
            <button className="btn ghost" disabled={!fields.review && !fields.review_headline} onClick={() => openBookPreview(book, fields)} title="Opens the public page in a new tab with this text. Nothing is saved or published.">
              Preview ↗
            </button>
            {dirty && <span className="small muted">Unsaved changes</span>}
          </div>
          {published && <p className="small muted">Saving changes keeps the original publish date.</p>}
        </div>
      )}
    </section>
  );
}
