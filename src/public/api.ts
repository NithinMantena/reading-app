// Client for the public, no-sign-in part of the API. Deliberately independent of supabase-js
// so the public bundle stays small.
import type { PublicAskRequest, PublicAskResponse, PublicSite } from "./types";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || undefined;
const PUBLIC_BASE = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/api/v1/public` : null;
/** Without a backend (local design work) the site renders the bundled fixture. */
export const usingFixture = !PUBLIC_BASE || import.meta.env.VITE_PUBLIC_FIXTURE === "1";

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
    return raw ? (JSON.parse(raw) as PublicSite) : null;
  } catch {
    return null;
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
