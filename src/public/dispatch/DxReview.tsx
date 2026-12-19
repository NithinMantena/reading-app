// /books/:slug/review in the Dispatch design. A book with a design of its own in the registry
// (reviews/index.ts; Chip War is one) keeps that design; every other review is a newsletter post
// (DxGenericReview). A book without a published review has no review page: the visitor lands on
// the book instead.
import { Navigate, useParams } from "react-router-dom";
import { PageSkeleton } from "../components/Bits";
import { findBook, hasReview } from "../lib/books";
import { useReviewDesign } from "../reviews";
import { useTitle } from "../site";
import type { PublicSite } from "../types";
import DxGenericReview from "./DxGenericReview";
import NotFound from "./DxNotFound";

export default function DxReview({ site }: { site: PublicSite }) {
  const { slug } = useParams();
  const book = findBook(site, slug);
  const reviewed = Boolean(book && hasReview(book));
  useTitle(book ? (reviewed ? `${book.title}, a review` : book.title) : "Not on the shelf");
  const { design, pending } = useReviewDesign(reviewed ? book?.slug : null);

  if (!book) return <NotFound kind="book" />;
  if (!reviewed) return <Navigate to={`/books/${book.slug}`} replace />;
  if (pending) return <PageSkeleton variant="book" />;
  const Design = design?.default ?? DxGenericReview;
  return <Design key={book.slug} book={book} site={site} />;
}
