import type { MouseEvent } from "react";
import { useHref, useLocation, useNavigate } from "react-router-dom";
import { findBook, findUpNext } from "../lib/books";
import { transitionBack } from "../lib/motion";
import { backLabel, cameFrom } from "../lib/trail";
import type { PublicSite } from "../types";
import { Arrow } from "./Bits";
import { TLink } from "./TLink";

/**
 * The back arrow at the top of a book page. Opened from somewhere on the site, it returns to that
 * page at the spot the reader left (a history step, so the scroll position comes back) and is
 * named after it: "Home", "Reviews", "The shelf", or the book they came from. Opened directly,
 * from a shared link or a new tab, it falls back to `fallback`.
 */
export function BackCrumb({ site, fallback }: { site: PublicSite; fallback: { to: string; label: string } }) {
  const location = useLocation();
  const navigate = useNavigate();
  const from = cameFrom(location.key);
  const href = useHref(from?.path ?? fallback.to);

  if (!from) {
    return (
      <TLink to={fallback.to}>
        <Arrow back />
        {fallback.label}
      </TLink>
    );
  }

  const label = backLabel(from.path, (slug) => findBook(site, slug)?.title ?? findUpNext(site, slug)?.title ?? null);
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    transitionBack(() => navigate(-1));
  };
  return (
    <a href={href} onClick={handle}>
      <Arrow back />
      {label}
    </a>
  );
}
