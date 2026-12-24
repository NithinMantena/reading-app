import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { attachDepth, attachTilt, pageArrived } from "../lib/motion";
import { notePageChange, persistTrail, savedScroll, saveScroll } from "../lib/trail";
import { Logo } from "./Logo";
import { OwnerLink } from "./OwnerLink";
import { useSiteState } from "../site";
import { TLink } from "./TLink";

/**
 * SVG filter that turns a flat fill into a marker smear: the edges are roughened a little, and
 * fine streaks along the stroke thin the ink the way a felt tip does. Referenced from CSS.
 */
function InkDefs() {
  return (
    <svg className="nn-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id="nn-ink" x="-5%" y="-40%" width="110%" height="180%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035 0.5" numOctaves="2" seed="7" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="3.5" xChannelSelector="R" yChannelSelector="G" result="rough" />
          <feTurbulence type="fractalNoise" baseFrequency="0.006 0.9" numOctaves="1" seed="11" result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.7 1.32" result="streaks" />
          <feComposite in="rough" in2="streaks" operator="in" />
        </filter>
      </defs>
    </svg>
  );
}

/**
 * Scrolls to `y`, trying again for a moment while the page is still growing (covers and lazy
 * sections settling) and giving up as soon as the reader scrolls themselves.
 */
function restoreScroll(y: number): () => void {
  let frames = 0;
  let raf = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchstart", stop);
    window.removeEventListener("keydown", stop);
  };
  const step = () => {
    if (stopped) return;
    window.scrollTo(0, y);
    frames += 1;
    if (Math.abs(window.scrollY - y) <= 2 || frames > 45) {
      stop();
      return;
    }
    raf = requestAnimationFrame(step);
  };
  window.addEventListener("wheel", stop, { passive: true });
  window.addEventListener("touchstart", stop, { passive: true });
  window.addEventListener("keydown", stop);
  step();
  return stop;
}

/** Whether this document was loaded by a reload or the back/forward buttons. */
function returningLoad(): boolean {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    return nav?.type === "reload" || nav?.type === "back_forward";
  } catch {
    return false;
  }
}

export function Layout({ children }: { children: ReactNode }) {
  const { site, status } = useSiteState();
  const location = useLocation();
  const { pathname } = location;
  const navType = useNavigationType();
  // The page on screen, so scrolling is credited to it and the next page knows where it came from.
  const current = useRef<{ key: string; path: string } | null>(null);
  const previous = useRef<{ key: string; path: string } | null>(null);
  // Noted while rendering, not in an effect: the new page (and its back arrow) renders before
  // Layout's effects run, and the arrow needs to know where it came from on that first render.
  if (current.current?.key !== location.key) {
    const here = { key: location.key, path: location.pathname + location.search };
    notePageChange(navType, here.key, current.current);
    previous.current = current.current;
    current.current = here;
  }
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const first = useRef(true);
  const name = site?.profile.name || "Nithin's Nightstand";
  // Both this and the journal hold their place in the menu until the library says otherwise, so it doesn't jump.
  const ask = site?.ai_enabled ?? true;
  // The journal is linked (header and footer alike) once it has something in it, and while it is open.
  const journal = !site || site.journal.length > 0 || pathname.startsWith("/journal");

  useEffect(() => (rootRef.current ? attachTilt(rootRef.current) : undefined), []);
  useEffect(() => (rootRef.current ? attachDepth(rootRef.current) : undefined), []);

  // Scroll positions are remembered per page here rather than left to the browser, which often
  // restores them before the earlier page has been drawn again (and so lands short).
  useEffect(() => {
    const prior = window.history.scrollRestoration;
    try {
      window.history.scrollRestoration = "manual";
    } catch {
      /* not supported */
    }
    const onScroll = () => {
      if (current.current) saveScroll(current.current.key, window.scrollY);
    };
    const onHide = () => {
      onScroll();
      persistTrail();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      onHide();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
      try {
        window.history.scrollRestoration = prior;
      } catch {
        /* not supported */
      }
    };
  }, []);

  // New pages start at the top; back and forward (and a reload) return to where the page was left.
  useLayoutEffect(() => {
    const here = { key: location.key };
    const prev = previous.current;
    const isFirst = first.current;
    first.current = false;
    // A filter change on the same page (the shelf's search params) keeps the reader where they are.
    const newPage = !isFirst && (!prev || prev.path.split("?")[0] !== location.pathname);
    let cancel: (() => void) | undefined;
    // On the first page of a visit, only a reload or a return through history picks up a saved spot:
    // a fresh visit starts at the top even though the tab may remember an earlier one.
    if (navType === "POP" && (!isFirst || returningLoad())) {
      const y = savedScroll(here.key);
      if (y !== null) cancel = restoreScroll(y);
    } else if (newPage) {
      window.scrollTo(0, 0);
    }
    if (newPage) mainRef.current?.focus({ preventScroll: true });
    pageArrived();
    return cancel;
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps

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
    <div className={`nn${!site && status === "loading" ? " is-loading" : ""}`} ref={rootRef}>
      <a className="nn-skip" href="#nn-main">
        Skip to content
      </a>
      <InkDefs />
      {/* With the journal in it the nav is too long for a small phone beside the full name (base.css). */}
      <header className={`nn-header${journal ? " nn-header--long" : ""}`}>
        <div className="nn-wrap nn-header__in">
          <TLink to="/" className="nn-brand" aria-label={`${name}, home`}>
            <Logo className="nn-brand__mark" size={26} />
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
            <p className="nn-footer__name">
              <Logo className="nn-footer__mark" size={22} />
              {name}
            </p>
            {site?.profile.tagline && <p className="nn-footer__tag">{site.profile.tagline}</p>}
          </div>
          <nav className="nn-footer__nav" aria-label="Footer">
            <TLink to="/reviews">Reviews</TLink>
            <TLink to="/books">Books</TLink>
            <TLink to="/up-next">Up next</TLink>
            {journal && <TLink to="/journal">Journal</TLink>}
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
