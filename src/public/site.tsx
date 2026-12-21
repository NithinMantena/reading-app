// One fetch of the public payload per page load, shared with every page through context.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cachedSite, fetchSite, lastVisit } from "./api";
import { visitSince } from "./lib/motion";
import { isLivePreview, liveMessage, tellDesk } from "./live";
import type { PublicSite } from "./types";

export type SiteStatus = "loading" | "ready" | "error";

export interface SiteState {
  site: PublicSite | null;
  status: SiteStatus;
  /** True while a fresh copy is being fetched behind cached data. */
  refreshing: boolean;
  retry: () => void;
  /** ISO time of this visitor's previous visit, or null on a first visit. */
  since: string | null;
  /** Stable "now" for this page load, so new-arrival maths does not flicker between renders. */
  now: number;
}

const SiteContext = createContext<SiteState | null>(null);

export function SiteProvider({ children, initial }: { children: ReactNode; initial?: PublicSite | null }) {
  // The desk's live preview draws only what the desk sends it, never a stored copy.
  const [site, setSite] = useState<PublicSite | null>(() => initial ?? (isLivePreview ? null : cachedSite()));
  const [status, setStatus] = useState<SiteStatus>(() => (site ? "ready" : "loading"));
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [since] = useState<string | null>(() => (typeof window === "undefined" || isLivePreview ? null : visitSince(lastVisit)));
  const [now] = useState(() => Date.now());
  const hasSite = useRef(site !== null);

  useEffect(() => {
    if (initial || !isLivePreview) return;
    const onMessage = (e: MessageEvent) => {
      const msg = liveMessage(e);
      if (msg?.type !== "nn-live-site" || !msg.site) return;
      hasSite.current = true;
      setSite(msg.site);
      setStatus("ready");
    };
    window.addEventListener("message", onMessage);
    tellDesk({ type: "nn-live-ready" });
    return () => window.removeEventListener("message", onMessage);
  }, [initial]);

  useEffect(() => {
    if (initial || isLivePreview) return;
    const ctrl = new AbortController();
    setRefreshing(true);
    if (!hasSite.current) setStatus("loading");
    fetchSite(ctrl.signal)
      .then((fresh) => {
        if (ctrl.signal.aborted) return;
        hasSite.current = true;
        setSite(fresh);
        setStatus("ready");
      })
      .catch(() => {
        if (ctrl.signal.aborted) return;
        // Keep showing the cached copy if there is one; only a cold load shows the error state.
        if (!hasSite.current) setStatus("error");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setRefreshing(false);
      });
    return () => ctrl.abort();
  }, [attempt, initial]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const value = useMemo<SiteState>(() => ({ site, status, refreshing, retry, since, now }), [site, status, refreshing, retry, since, now]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSiteState(): SiteState {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error("useSiteState must be used inside SiteProvider");
  return ctx;
}

const SITE_NAME = "Nithin's Nightstand";

/** Sets the tab title: "Page · Nithin's Nightstand", or just the site name on the home page. */
export function useTitle(page?: string | null) {
  const name = useContext(SiteContext)?.site?.profile.name || SITE_NAME;
  useEffect(() => {
    document.title = page ? `${page} · ${name}` : name;
  }, [page, name]);
}
