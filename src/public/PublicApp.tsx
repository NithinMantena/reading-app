// The public face of Nithin's Nightstand: no sign-in, no supabase-js, one payload shared by every page.
import { Component, useEffect, type ReactNode } from "react";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { isLivePreview, liveMessage, safeLivePath, tellDesk } from "./live";
import { clearCachedSite } from "./api";
import { LoadError, PageSkeleton } from "./components/Bits";
import { Layout } from "./components/Layout";
import { fetchDrawings } from "./components/Scene";
import { hasReview } from "./lib/books";
import Ask from "./pages/Ask";
import BookPage from "./pages/Book";
import Home from "./pages/Home";
import { JournalEntryPage, JournalList } from "./pages/Journal";
import NotFound from "./pages/NotFound";
import PreviewPage from "./pages/Preview";
import ReviewPage from "./pages/Review";
import Reviews from "./pages/Reviews";
import Shelf from "./pages/Shelf";
import UpNextList from "./pages/UpNextList";
import UpNextPage from "./pages/UpNextPage";
import { loadReviewDesign } from "./reviews";
import { SiteProvider, useSiteState } from "./site";
import { countVisit } from "./visits";
import type { PublicSite } from "./types";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/pages.css";
import "./styles/editorial.css";
import "./styles/motion.css";
import "./styles/review.css";
import "./styles/guide.css";
import "./styles/bands.css";
import "./styles/scenes.css";
import "./styles/front-table.css";

type Skeleton = "home" | "shelf" | "book" | "text";

/** Renders a page once the payload is here; until then a skeleton in the page's shape, or a retry. */
function Page({ skeleton, render }: { skeleton: Skeleton; render: (site: PublicSite) => JSX.Element }) {
  const { site, status, refreshing, retry } = useSiteState();
  if (site) return render(site);
  if (status === "error") return <LoadError onRetry={retry} busy={refreshing} />;
  return <PageSkeleton variant={skeleton} />;
}

/** In the desk's live preview: go where the desk asks, and tell it which page is showing. */
function LiveBridge() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const msg = liveMessage(e);
      if (msg?.type === "nn-live-nav") {
        const path = safeLivePath(msg.path);
        if (path) navigate(path);
      } else if (msg?.type === "nn-live-scroll" && typeof msg.id === "string") {
        const go = (tries: number) => {
          const el = document.getElementById(msg.id);
          // Scroll this page only: scrollIntoView would also scroll the desk around the frame.
          if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 80), behavior: "smooth" });
          else if (tries > 0) window.setTimeout(() => go(tries - 1), 120);
        };
        go(10);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [navigate]);
  useEffect(() => tellDesk({ type: "nn-live-at", path: pathname + search }), [pathname, search]);
  return null;
}

/** On the live site: count each page as it opens. */
function VisitCounter() {
  const { pathname } = useLocation();
  useEffect(() => countVisit(pathname), [pathname]);
  return null;
}

/**
 * Once the page on screen has settled, fetches what a book page needs next (the scene drawings and
 * the review pages designed for one book), so pressing a book doesn't open on a half-empty page.
 */
function WarmUp() {
  const { site } = useSiteState();
  useEffect(() => {
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!site || saver) return;
    const timer = window.setTimeout(() => {
      void fetchDrawings();
      for (const book of [...site.finished, ...site.reading_now]) if (hasReview(book)) void loadReviewDesign(book.slug);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [site]);
  return null;
}

function PublicRoutes() {
  return (
    <Layout>
      <WarmUp />
      {isLivePreview ? <LiveBridge /> : <VisitCounter />}
      <Routes>
        <Route index element={<Page skeleton="home" render={(site) => <Home site={site} />} />} />
        <Route path="books" element={<Page skeleton="shelf" render={(site) => <Shelf site={site} />} />} />
        <Route path="books/:slug" element={<Page skeleton="book" render={(site) => <BookPage site={site} />} />} />
        <Route path="reviews" element={<Page skeleton="shelf" render={(site) => <Reviews site={site} />} />} />
        <Route path="books/:slug/review" element={<Page skeleton="book" render={(site) => <ReviewPage site={site} />} />} />
        <Route path="up-next" element={<Page skeleton="shelf" render={(site) => <UpNextList site={site} />} />} />
        <Route path="up-next/:slug" element={<Page skeleton="book" render={(site) => <UpNextPage site={site} />} />} />
        <Route path="journal" element={<Page skeleton="text" render={(site) => <JournalList site={site} />} />} />
        <Route path="journal/:slug" element={<Page skeleton="text" render={(site) => <JournalEntryPage site={site} />} />} />
        <Route path="ask" element={<Page skeleton="text" render={(site) => <Ask site={site} />} />} />
        <Route path="preview/:kind/:slug" element={<Page skeleton="book" render={(site) => <PreviewPage site={site} />} />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}

/**
 * Last line of defence: a page that throws (say, on an unexpected payload) shows a calm message
 * instead of a blank screen. Reloading drops the stored copy so the fresh payload is used.
 */
class PageCrashGuard extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div className="nn-wrap nn-state" role="alert">
        <p className="nn-eyebrow">A moment, please</p>
        <h1 className="nn-state__title">This page didn't open properly.</h1>
        <p className="nn-state__text">Reloading usually fixes it.</p>
        <button
          type="button"
          className="nn-btn"
          onClick={() => {
            clearCachedSite();
            window.location.reload();
          }}
        >
          Reload
        </button>
      </div>
    );
  }
}

export default function PublicApp({ initialSite }: { initialSite?: PublicSite | null }) {
  return (
    <SiteProvider initial={initialSite}>
      <PageCrashGuard>
        <PublicRoutes />
      </PageCrashGuard>
    </SiteProvider>
  );
}
