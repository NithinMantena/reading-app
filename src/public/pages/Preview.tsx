import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { mergePreview, readPreview } from "../preview";
import { useTitle } from "../site";
import type { PublicSite } from "../types";
import { findBook, hasReview } from "../lib/books";
import BookPage from "../dispatch/DxBook";
import { JournalEntryPage } from "../dispatch/DxJournal";
import ReviewPage from "../dispatch/DxReview";
import { Kicker } from "../dispatch/parts";

const DESK = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/desk`;

function Banner({ back }: { back: string }) {
  return (
    <div className="nn-preview" role="note">
      <p className="nn-preview__text">
        <strong>Preview.</strong> This draft is only in this browser. Nothing is published until you press Publish on your desk.
      </p>
      <a className="nn-preview__back" href={back}>
        Back to the desk
      </a>
    </div>
  );
}

/**
 * A book's page only points to its review, so a draft review is previewed on the review page,
 * where the words actually show. A draft with no review text shows the book's page.
 */
function BookDraft({ site, slug }: { site: PublicSite; slug: string }) {
  const book = findBook(site, slug);
  return book && hasReview(book) ? <ReviewPage site={site} /> : <BookPage site={site} />;
}

/** /preview/books/:slug and /preview/journal/:slug: the public page with the desk's draft laid over it. */
export default function PreviewPage({ site }: { site: PublicSite }) {
  const { kind, slug } = useParams();
  const draft = useMemo(() => readPreview(), []);
  const matches = draft && ((kind === "books" && draft.kind === "book" && draft.book.slug === slug) || (kind === "journal" && draft.kind === "journal" && draft.entry.slug === slug));
  const merged = useMemo(() => (draft && matches ? mergePreview(site, draft) : null), [site, draft, matches]);
  useTitle(merged ? "Preview" : "Nothing to preview");

  if (!merged || !draft) {
    return (
      <div className="dx-wrap dxa-state">
        <Kicker className="dx-kicker--hi">Preview</Kicker>
        <h1 className="dxa-state__title">There is no draft to preview in this browser.</h1>
        <p className="dxa-state__text">Open a review or journal entry on your desk and press Preview.</p>
      </div>
    );
  }

  return (
    <>
      <Banner back={draft.kind === "book" ? DESK : `${DESK}/journal`} />
      {draft.kind === "book" ? <BookDraft site={merged} slug={draft.book.slug} /> : <JournalEntryPage site={merged} />}
    </>
  );
}
