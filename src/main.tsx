import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import PublicApp from "./public/PublicApp";
import Decoy, { DECOY_PATHS } from "./public/pages/Decoy";
import { watchForStaleDeploy } from "./lib/staleDeploy";
import "./fonts.css";

watchForStaleDeploy();

const DeskApp = lazy(() => import("./desk/DeskApp"));

const basename = import.meta.env.BASE_URL.replace(/\/$/, "");

/** Old desk links (bot, MCP, bookmarks) used to live at the site root. */
function LegacyRedirect({ section }: { section: string }) {
  const { "*": rest } = useParams();
  const { search } = useLocation();
  return <Navigate to={`/desk/${section}${rest ? `/${rest}` : ""}${search}`} replace />;
}

/** GitHub sign-in returns to the site root with ?code=...; hand it to the desk. */
function Root() {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  if (params.has("code") || params.has("error_description") || hash.includes("access_token")) {
    return <Navigate to={`/desk${search}${hash}`} replace />;
  }
  return <PublicApp />;
}

function DeskFallback() {
  return (
    <main className="content">
      <p className="muted">Loading your desk…</p>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {/* Page changes are drawn at once, not as React transitions: transitionTo (public/lib/motion.ts)
        needs the new page on screen before it takes its picture of it. */}
    <BrowserRouter basename={basename} useTransitions={false}>
      <Routes>
        <Route
          path="/desk/*"
          element={
            <Suspense fallback={<DeskFallback />}>
              <DeskApp />
            </Suspense>
          }
        />
        {(["library", "queue", "discover", "preferences"] as const).map((s) => (
          <Route key={s} path={`/${s}/*`} element={<LegacyRedirect section={s} />} />
        ))}
        {/* Joke pages for scanners poking at admin and config paths; no network, no tracking. */}
        {DECOY_PATHS.map((p) => (
          <Route key={p} path={`${p}/*`} element={<Decoy />} />
        ))}

        <Route path="/*" element={<Root />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);
