import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { mergePreview, readPreview } from "../preview";
import { useTitle } from "../site";
import type { PublicSite } from "../types";
import BookPage from "./Book";
import { JournalEntryPage } from "./Journal";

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

/** /preview/books/:slug and /preview/journal/:slug: the public page with the desk's draft laid over it. */
export default function PreviewPage({ site }: { site: PublicSite }) {
  const { kind, slug } = useParams();
  const draft = useMemo(() => readPreview(), []);
  const matches = draft && ((kind === "books" && draft.kind === "book" && draft.book.slug === slug) || (kind === "journal" && draft.kind === "journal" && draft.entry.slug === slug));
  const merged = useMemo(() => (draft && matches ? mergePreview(site, draft) : null), [site, draft, matches]);
  useTitle(merged ? "Preview" : "Nothing to preview");

  if (!merged || !draft) {
    return (
      <div className="nn-wrap nn-state">
        <p className="nn-eyebrow">Preview</p>
        <h1 className="nn-state__title">There is no draft to preview in this browser.</h1>
        <p className="nn-state__text">Open a review or journal entry on your desk and press Preview.</p>
      </div>
    );
  }

  return (
    <>
      <Banner back={draft.kind === "book" ? DESK : `${DESK}/journal`} />
      {draft.kind === "book" ? <BookPage site={merged} /> : <JournalEntryPage site={merged} />}
    </>
  );
}
