// The public face of Nithin's Nightstand: no sign-in, no supabase-js, one payload shared by every page.
import { Component, type ReactNode } from "react";
import { Route, Routes } from "react-router-dom";
import { clearCachedSite } from "./api";
import { LoadError, PageSkeleton } from "./components/Bits";
import { DxLayout } from "./dispatch/DxLayout";
import DxHome from "./dispatch/DxHome";
import Ask from "./dispatch/DxAsk";
import BookPage from "./dispatch/DxBook";
import { JournalEntryPage, JournalList } from "./dispatch/DxJournal";
import NotFound from "./dispatch/DxNotFound";
import PreviewPage from "./pages/Preview";
import ReviewPage from "./dispatch/DxReview";
import Reviews from "./dispatch/DxReviews";
import Shelf from "./dispatch/DxShelf";
import UpNextList from "./dispatch/DxUpNextList";
import UpNextPage from "./dispatch/DxUpNextPage";
import { SiteProvider, useSiteState } from "./site";
import type { PublicSite } from "./types";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/pages.css";
import "./styles/editorial.css";
import "./styles/motion.css";
import "./styles/review.css";
import "./styles/guide.css";
import "./styles/bands.css";
import "./dispatch/dispatch.css";

type Skeleton = "home" | "shelf" | "book" | "text";

/** Renders a page once the payload is here; until then a skeleton in the page's shape, or a retry. */
function Page({ skeleton, render }: { skeleton: Skeleton; render: (site: PublicSite) => JSX.Element }) {
  const { site, status, refreshing, retry } = useSiteState();
  if (site) return render(site);
  if (status === "error") return <LoadError onRetry={retry} busy={refreshing} />;
  return <PageSkeleton variant={skeleton} />;
}

function PublicRoutes() {
  return (
    <DxLayout>
      <Routes>
        <Route index element={<Page skeleton="home" render={(site) => <DxHome site={site} />} />} />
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
    </DxLayout>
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
