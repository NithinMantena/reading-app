import { forwardRef, type MouseEvent } from "react";
import { Link, useHref, useNavigate, type LinkProps } from "react-router-dom";
import { canViewTransition, findCover, transitionTo } from "../lib/motion";

interface TLinkProps extends Omit<LinkProps, "to"> {
  to: string;
  /** Carry the cover inside this link across to the next page's hero cover. */
  morph?: boolean;
}

/**
 * A router link that navigates inside a view transition where the browser supports it.
 * Modified clicks (new tab and so on) and unsupported browsers behave like a normal link.
 */
export const TLink = forwardRef<HTMLAnchorElement, TLinkProps>(function TLink({ to, morph = false, onClick, ...rest }, ref) {
  const navigate = useNavigate();
  const href = useHref(to);
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (rest.target && rest.target !== "_self") return;
    if (!canViewTransition()) return;
    e.preventDefault();
    // The cover inside the link carries across; a text link to a book borrows that book's cover
    // if one is on screen (the hero's title and button, for instance).
    const slug = /^\/(?:books|up-next)\/([^/?#]+)/.exec(to)?.[1];
    const source = (morph ? e.currentTarget.querySelector<HTMLElement>("[data-cover]") : null) ?? (slug ? findCover(slug) : null);
    // Like a plain link, pressing a link to the page you are on does not add a history entry.
    const samePage = href === window.location.pathname + window.location.search;
    transitionTo(() => navigate(to, { replace: rest.replace ?? samePage, state: rest.state }), source);
  };
  return <Link ref={ref} to={to} onClick={handle} {...rest} />;
});
