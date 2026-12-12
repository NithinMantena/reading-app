// The public face of Nithin's Nightstand: no sign-in, no supabase-js, one payload shared by every page.
import { Route, Routes } from "react-router-dom";
import { LoadError, PageSkeleton } from "./components/Bits";
import { Layout } from "./components/Layout";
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
    <Layout>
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

export default function PublicApp({ initialSite }: { initialSite?: PublicSite | null }) {
  return (
    <SiteProvider initial={initialSite}>
      <PublicRoutes />
    </SiteProvider>
  );
}
