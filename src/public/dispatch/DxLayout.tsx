// The frame of the Dispatch design: a newspaper masthead on the front page, a slim one inside,
// and a black colophon at the foot. Keeps the old layout's duties (skip link, focus and scroll
// on navigation, journal and Ask links only when they have something to show).
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { OwnerLink } from "../components/OwnerLink";
import { TLink } from "../components/TLink";
import { pluralise } from "../lib/books";
import { useSiteState } from "../site";
import { dateline } from "./parts";

export function DxLayout({ children }: { children: ReactNode }) {
  const { site, now } = useSiteState();
  const { pathname } = useLocation();
  const navType = useNavigationType();
  const mainRef = useRef<HTMLElement | null>(null);
  const lastPath = useRef(pathname);
  const name = site?.profile.name || "Nithin's Nightstand";
  const ask = site?.ai_enabled ?? false;
  const journal = !site || site.journal.length > 0 || pathname.startsWith("/journal");
  const home = pathname === "/" || pathname === "";

  // A new page starts at the top with focus on its content; back and forward keep the browser's
  // restored position. A change to the query alone (typing in the library's search, a filter) is
  // not a new page: focus and scroll stay where they are.
  useLayoutEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (navType !== "POP") window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname, navType]);

  const onReview = /^\/books\/[^/]+\/review\/?$/.test(pathname);
  const nav = (to: string, label: string) => {
    const active = to === "/reviews" ? pathname.startsWith("/reviews") || onReview : !(to === "/books" && onReview) && (pathname === to || pathname.startsWith(`${to}/`));
    return (
      <TLink to={to} className={`dx-nav__link${active ? " is-on" : ""}`} aria-current={active ? "page" : undefined}>
        {label}
      </TLink>
    );
  };
  const links = (
    <>
      {nav("/reviews", "Reviews")}
      {nav("/books", "Library")}
      {nav("/up-next", "Up next")}
      {journal && nav("/journal", "Journal")}
      {ask && nav("/ask", "Ask")}
    </>
  );
  const issue = site ? `No. ${site.finished.length}` : "";

  return (
    <div className="nn dx">
      <a className="nn-skip" href="#nn-main">
        Skip to content
      </a>
      {home ? (
        <header className="dx-mast">
          <div className="dx-wrap">
            <div className="dx-mast__strip">
              <span>
                {issue && <b>{issue}</b>} <span className="dx-mast__date">{dateline(now)}</span>
              </span>
              <nav className="dx-nav" aria-label="Main">
                {links}
              </nav>
            </div>
            <TLink to="/" className="dx-mast__name" aria-label={`${name}, home`}>
              {name}
            </TLink>
            <div className="dx-mast__sub">
              <p className="dx-mast__tag">{site?.profile.tagline || "Books I've read, what I thought of them, and what I'm reading next."}</p>
              {site && (
                <p className="dx-mast__counts">
                  {pluralise(site.finished.length, "book")} finished · {site.reading_now.length} on the nightstand · {site.up_next.length} in the stack
                </p>
              )}
            </div>
          </div>
        </header>
      ) : (
        <header className="dx-bar">
          <div className="dx-wrap dx-bar__in">
            <TLink to="/" className="dx-bar__name" aria-label={`${name}, home`}>
              {name}
            </TLink>
            <nav className="dx-nav" aria-label="Main">
              {links}
            </nav>
          </div>
        </header>
      )}
      <main id="nn-main" className="dx-main" ref={mainRef} tabIndex={-1}>
        <div className="dx-page" key={pathname}>
          {children}
        </div>
      </main>
      <footer className="dx-foot">
        <div className="dx-wrap dx-foot__in">
          <div>
            <p className="dx-foot__name">{name}</p>
            {site?.profile.tagline && <p className="dx-foot__tag">{site.profile.tagline}</p>}
          </div>
          <nav className="dx-foot__nav" aria-label="Footer">
            <TLink to="/reviews">Reviews</TLink>
            <TLink to="/books">Library</TLink>
            <TLink to="/up-next">Up next</TLink>
            {journal && <TLink to="/journal">Journal</TLink>}
            {ask && <TLink to="/ask">Ask</TLink>}
            <Link to="/desk" className="dx-foot__desk">
              Desk
            </Link>
            <OwnerLink target={{ kind: "public" }} label="Edit site in desk" />
          </nav>
        </div>
      </footer>
    </div>
  );
}
