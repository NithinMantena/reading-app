// Client for the public, no-sign-in part of the API. Deliberately independent of supabase-js
// so the public bundle stays small.
import type { PublicAskRequest, PublicAskResponse, PublicSite } from "./types";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || undefined;
const PUBLIC_BASE = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/api/v1/public` : null;
/** Without a backend (local design work) the site renders the bundled fixture. */
export const usingFixture = !PUBLIC_BASE || import.meta.env.VITE_PUBLIC_FIXTURE === "1";

/** A private preview build (.github/workflows/preview.yml): it reads the live library but never sends anything to it. */
export const sitePreview = import.meta.env.VITE_SITE_PREVIEW === "1";

const CACHE_KEY = "nn.site.v1";

export class PublicApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

/** Last payload seen in this browser, for an instant first paint while the fresh one loads. */
export function cachedSite(): PublicSite | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const site: unknown = JSON.parse(raw);
    if (looksLikeSite(site)) return site;
    localStorage.removeItem(CACHE_KEY);
    return null;
  } catch {
    return null;
  }
}

/** Shape check for a stored payload: one from an older build, or a damaged one, is dropped. */
export function looksLikeSite(s: unknown): s is PublicSite {
  if (!s || typeof s !== "object") return false;
  const o = s as Record<string, unknown>;
  if (!o.profile || typeof o.profile !== "object" || !o.stats || typeof o.stats !== "object") return false;
  const lists = ["finished", "reading_now", "up_next", "journal"];
  if (!lists.every((k) => Array.isArray(o[k]))) return false;
  const okItem = (b: unknown, books: boolean) => {
    const x = b as Record<string, unknown> | null;
    return !!x && typeof x.slug === "string" && Array.isArray(x.authors) && Array.isArray(x.topics) && (!books || Array.isArray(x.key_ideas));
  };
  return (
    (o.finished as unknown[]).every((b) => okItem(b, true)) &&
    (o.reading_now as unknown[]).every((b) => okItem(b, true)) &&
    (o.up_next as unknown[]).every((b) => okItem(b, false))
  );
}

export function clearCachedSite(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* blocked storage: nothing to clear */
  }
}

export async function fetchSite(signal?: AbortSignal): Promise<PublicSite> {
  if (usingFixture) {
    const { FIXTURE } = await import("./fixture");
    return FIXTURE;
  }
  const res = await fetch(`${PUBLIC_BASE}/site`, { signal, headers: { accept: "application/json" } });
  if (!res.ok) throw new PublicApiError(res.status, "site_unavailable", "The library could not be loaded");
  const site = (await res.json()) as PublicSite;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(site));
  } catch {
    /* storage full or blocked: fine */
  }
  return site;
}

export async function askLibrary(req: PublicAskRequest, signal?: AbortSignal): Promise<PublicAskResponse> {
  if (usingFixture) {
    await new Promise((r) => setTimeout(r, 900));
    return { answer: "This is a sample answer shown while designing without a backend. The live site answers from Nithin's published library.", books: ["thinking-fast-and-slow"] };
  }
  if (sitePreview) return { answer: "This is a private preview, so your question was not sent. On the live site the answer appears here.", books: [] };
  const res = await fetch(`${PUBLIC_BASE}/ask`, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(req),
  });
  const body = (await res.json().catch(() => ({}))) as Partial<PublicAskResponse> & { error?: { code?: string; message?: string } };
  if (!res.ok) throw new PublicApiError(res.status, body.error?.code ?? "ask_failed", body.error?.message ?? "Something went wrong");
  return body as PublicAskResponse;
}

const VISIT_KEY = "nn.lastVisit";
/** When this browser last saw the site (ISO), read once per page load; then stamped to now. */
export function lastVisit(): string | null {
  const w = window as unknown as { __nnLastVisit?: string | null };
  if (w.__nnLastVisit !== undefined) return w.__nnLastVisit;
  let prev: string | null = null;
  try {
    prev = localStorage.getItem(VISIT_KEY);
    localStorage.setItem(VISIT_KEY, new Date().toISOString());
  } catch {
    /* ignore */
  }
  w.__nnLastVisit = prev;
  return prev;
}
