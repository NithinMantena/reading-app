import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { attachDepth, attachTilt } from "../lib/motion";
import { OwnerLink } from "./OwnerLink";
import { useSiteState } from "../site";
import { TLink } from "./TLink";

function BrandMark() {
  return (
    <svg className="nn-brand__mark" viewBox="0 0 20 26" width="15" height="20" aria-hidden="true" focusable="false">
      <path d="M2 1.5h16v22.4l-8-5.6-8 5.6z" fill="currentColor" />
    </svg>
  );
}

/** SVG filter that roughens straight edges so fills read as ink on paper. Referenced from CSS. */
function InkDefs() {
  return (
    <svg className="nn-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id="nn-ink" x="-5%" y="-40%" width="110%" height="180%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035 0.6" numOctaves="2" seed="7" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { site } = useSiteState();
  const { pathname } = useLocation();
  const navType = useNavigationType();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const first = useRef(true);
  const name = site?.profile.name || "Nithin's Notes";
  const ask = site?.ai_enabled ?? false;
  // The journal joins the main nav once it has something in it; the footer always links to it.
  const journal = !site || site.journal.length > 0 || pathname.startsWith("/journal");

  useEffect(() => (rootRef.current ? attachTilt(rootRef.current) : undefined), []);
  useEffect(() => (rootRef.current ? attachDepth(rootRef.current) : undefined), []);

  // New pages start at the top; back and forward keep the browser's restored position.
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (navType !== "POP") window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname, navType]);

  const navItem = (to: string, label: string) => {
    // A book's review page belongs to Reviews, not Books.
    const onReview = /^\/books\/[^/]+\/review\/?$/.test(pathname);
    const active = to === "/reviews" ? pathname.startsWith("/reviews") || onReview : !(to === "/books" && onReview) && (pathname === to || pathname.startsWith(`${to}/`));
    return (
      <TLink to={to} className={`nn-nav__link${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined}>
        {label}
      </TLink>
    );
  };

  return (
    <div className="nn" ref={rootRef}>
      <a className="nn-skip" href="#nn-main">
        Skip to content
      </a>
      <InkDefs />
      <header className="nn-header">
        <div className="nn-wrap nn-header__in">
          <TLink to="/" className="nn-brand" aria-label={`${name}, home`}>
            <BrandMark />
            <span className="nn-brand__name">{name}</span>
          </TLink>
          <nav className="nn-nav" aria-label="Main">
            {navItem("/reviews", "Reviews")}
            {navItem("/books", "Books")}
            {navItem("/up-next", "Up next")}
            {journal && navItem("/journal", "Journal")}
            {ask && navItem("/ask", "Ask")}
          </nav>
        </div>
      </header>
      <main id="nn-main" className="nn-main" ref={mainRef} tabIndex={-1}>
        <div className="nn-page" key={pathname}>
          {children}
        </div>
      </main>
      <footer className="nn-footer">
        <div className="nn-wrap nn-footer__in">
          <div>
            <p className="nn-footer__name">{name}</p>
            {site?.profile.tagline && <p className="nn-footer__tag">{site.profile.tagline}</p>}
          </div>
          <nav className="nn-footer__nav" aria-label="Footer">
            <TLink to="/reviews">Reviews</TLink>
            <TLink to="/books">Books</TLink>
            <TLink to="/up-next">Up next</TLink>
            <TLink to="/journal">Journal</TLink>
            {ask && <TLink to="/ask">Ask</TLink>}
            <Link to="/desk" className="nn-footer__desk">
              Desk
            </Link>
            <OwnerLink target={{ kind: "public" }} label="Edit site in desk" />
          </nav>
        </div>
      </footer>
    </div>
  );
}
