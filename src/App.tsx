import { useEffect } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useAuth } from "./auth/AuthProvider";
import { Layout } from "./components/Layout";
import { SignIn } from "./views/SignIn";
import { Onboarding } from "./views/Onboarding";
import { Home } from "./views/Home";
import { Library } from "./views/Library";
import { BookDetail } from "./views/BookDetail";
import { Discover } from "./views/Discover";
import { Queue } from "./views/Queue";
import { Preferences } from "./views/Preferences";
import { Wishlist } from "./desk/Wishlist";
import { JournalList, JournalEditor } from "./desk/Journal";
import { DeskAsk } from "./desk/DeskAsk";
import { Tidy } from "./desk/Tidy";
import { PublicShell, PublicReviews } from "./desk/PublicSite";
import { SiteEditor } from "./desk/SiteEditor";
import { DeskFind } from "./desk/DeskFind";
import { RankBooks } from "./desk/RankBooks";
import { RETURN_KEY } from "./auth/returnTo";

export default function App() {
  const { status, settings } = useAuth();
  const navigate = useNavigate();
  const ready = status !== "unconfigured" && status !== "signed_out" && status !== "not_owner" && status !== "loading" && !!settings;
  useEffect(() => {
    if (!ready) return;
    let to: string | null = null;
    try {
      to = sessionStorage.getItem(RETURN_KEY);
      sessionStorage.removeItem(RETURN_KEY);
    } catch {
      // Private mode: nothing was stored.
    }
    if (to && to.startsWith("/desk/")) navigate(to, { replace: true });
  }, [ready, navigate]);

  if (status === "unconfigured" || status === "signed_out" || status === "not_owner") return <SignIn />;
  if (status === "loading" || !settings) {
    return (
      <main className="content">
        <p className="muted">Loading…</p>
      </main>
    );
  }
  if (!settings.onboarding_complete) return <Onboarding />;

  return (
    <Routes>
      <Route element={<Layout />}>
        {/* My reading */}
        <Route index element={<Home />} />
        <Route path="library" element={<Library />} />
        <Route path="library/:id" element={<BookDetail />} />
        <Route path="discover" element={<Discover />} />
        <Route path="discover/:horizon" element={<Discover />} />
        <Route path="queue" element={<Queue />} />
        <Route path="queue/:id" element={<Queue />} />
        <Route path="preferences" element={<Preferences />} />
        <Route path="wishlist" element={<Wishlist />} />
        <Route path="ask" element={<DeskAsk />} />
        <Route path="tidy" element={<Tidy />} />
        <Route path="rank" element={<RankBooks />} />

        {/* Public site: everything that changes what visitors see */}
        <Route path="public" element={<PublicShell />}>
          <Route index element={<SiteEditor />} />
          <Route path="reviews" element={<PublicReviews />} />
          {/* The old Featured, What shows and Settings pages are all in the editor now. */}
          <Route path="featured" element={<Navigate to="/desk/public" replace />} />
          <Route path="shows" element={<Navigate to="/desk/public" replace />} />
          <Route path="settings" element={<Navigate to="/desk/public" replace />} />
          <Route path="journal" element={<Navigate to="/desk/journal" replace />} />
        </Route>
        <Route path="journal" element={<PublicShell />}>
          <Route index element={<JournalList />} />
          <Route path=":id" element={<JournalEditor />} />
        </Route>

        {/* Links from the public site to the desk page behind it */}
        <Route path="find/books/:slug" element={<DeskFind kind="books" />} />
        <Route path="find/up-next/:slug" element={<DeskFind kind="up-next" />} />
        <Route path="find/journal/:slug" element={<DeskFind kind="journal" />} />
        <Route path="*" element={<Navigate to="/desk" replace />} />
      </Route>
    </Routes>
  );
}
