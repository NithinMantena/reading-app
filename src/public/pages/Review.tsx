import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { PageSkeleton } from "../components/Bits";
import { findBook, hasReview } from "../lib/books";
import GenericReview from "../reviews/GenericReview";
import { useReviewDesign } from "../reviews";
import { useTitle } from "../site";
import type { PublicSite } from "../types";
import NotFound from "./NotFound";

/**
 * /books/:slug/review: a book's review on a page of its own. A book with a design in the registry
 * gets that design; every other reviewed book gets the generic page coloured from its cover.
 * A book without a published review has no review page: the visitor lands on the book instead.
 */
export default function ReviewPage({ site }: { site: PublicSite }) {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const book = findBook(site, slug);
  const reviewed = Boolean(book && hasReview(book));
  useTitle(book ? (reviewed ? `${book.title}, a review` : book.title) : "Not on the shelf");
  const { design, pending } = useReviewDesign(reviewed ? book?.slug : null);

  if (!book) return <NotFound kind="book" />;
  if (!reviewed) return <Navigate to={`/books/${book.slug}`} replace />;
  if (pending) return <PageSkeleton variant="book" />;
  // The factory is on trial: it shows only at ?scene=1 until it has been checked on the live page.
  const onTrial = book.slug === "focus" && !params.has("scene");
  const Design = (onTrial ? null : design?.default) ?? GenericReview;
  return <Design key={book.slug} book={book} site={site} />;
}
