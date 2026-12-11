// Public, no-sign-in routes for the public site. Every byte returned here comes from the
// allowlist in _shared/publicSite.ts.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Handler } from "../index.ts";
import { serviceClient } from "../../_shared/auth.ts";
import { ApiError } from "../../_shared/http.ts";
import { shapePublicSite, profileSettings, type BookRow, type JournalRow } from "../../_shared/publicSite.ts";
import { aiAvailable, localDay, parseAsk, publicLibraryText, runAsk } from "../../_shared/ask.ts";
import type { PublicSite } from "../../_shared/publicTypes.ts";

const BOOK_COLUMNS = [
  "id", "title", "authors", "isbn", "topics", "cover_url", "description", "library_status", "archived_at",
  "public_hidden", "review_headline", "review", "key_ideas", "review_published_at", "favorite", "queue_rank",
  "created_at", "updated_at", "started_on", "finished_on", "rating",
].join(",");

export interface OwnerInfo { ownerId: string; timeZone: string; profile: unknown }

export async function ownerInfo(db: SupabaseClient): Promise<OwnerInfo> {
  const { data: owner } = await db.from("app_owner").select("user_id").eq("id", 1).maybeSingle();
  let q = db.from("user_settings").select("owner_id, time_zone, public_profile");
  if (owner?.user_id) q = q.eq("owner_id", owner.user_id);
  const { data: settings } = await q.limit(1).maybeSingle();
  const ownerId = owner?.user_id ?? settings?.owner_id;
  if (!ownerId) throw new ApiError(503, "not_ready", "The library is not set up yet");
  return { ownerId, timeZone: settings?.time_zone || "America/Chicago", profile: settings?.public_profile ?? null };
}

/** Load the rows the public site is built from. Columns are listed explicitly, too. */
export async function loadPublicSite(db: SupabaseClient, info: OwnerInfo): Promise<PublicSite> {
  const [books, sessions, journal, ai] = await Promise.all([
    db.from("books_with_latest_session").select(BOOK_COLUMNS).eq("owner_id", info.ownerId).is("archived_at", null).eq("public_hidden", false)
      .in("library_status", ["finished", "reading", "want_to_read"]),
    db.from("reading_sessions").select("book_id").eq("owner_id", info.ownerId).eq("status", "finished"),
    db.from("journal_entries").select("id,title,body,book_id,published_at,archived_at,created_at").eq("owner_id", info.ownerId)
      .not("published_at", "is", null).is("archived_at", null),
    aiAvailable(db),
  ]);
  if (books.error) throw new ApiError(500, "database_error", "Could not load the library");
  const counts = new Map<string, number>();
  for (const s of (sessions.data ?? []) as { book_id: string }[]) counts.set(s.book_id, (counts.get(s.book_id) ?? 0) + 1);
  const rows = ((books.data ?? []) as unknown as BookRow[]).map((b) => ({ ...b, finished_sessions: counts.get(b.id) ?? (b.library_status === "finished" ? 1 : 0) }));
  return shapePublicSite({ books: rows, journal: (journal.data ?? []) as JournalRow[], profile: info.profile, aiAvailable: ai });
}

// A warm isolate serves the same payload for a short while.
let cache: { site: PublicSite; at: number } | null = null;
const CACHE_MS = 20_000;

async function currentSite(db: SupabaseClient): Promise<{ site: PublicSite; info: OwnerInfo }> {
  const info = await ownerInfo(db);
  if (cache && Date.now() - cache.at < CACHE_MS) return { site: cache.site, info };
  const site = await loadPublicSite(db, info);
  cache = { site, at: Date.now() };
  return { site, info };
}

export const site: Handler = async () => {
  const { site } = await currentSite(serviceClient());
  const res = new Response(JSON.stringify(site), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=30, stale-while-revalidate=300",
      "access-control-allow-origin": "*",
    },
  });
  return { status: 200, body: res };
};

// Light per-visitor throttle on top of the daily dollar cap: 12 questions per 10 minutes per
// address per isolate. The dollar cap in the database is the real limit.
const hits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60_000;
const PER_WINDOW = 12;
export function throttle(key: string, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_WINDOW) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return true;
}

export const ask: Handler = async (_ctx, _p, body, _url, req) => {
  const input = parseAsk(body);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "unknown";
  if (!throttle(ip)) throw new ApiError(429, "too_many_questions", "That's a lot of questions at once. Please wait a few minutes.");
  const db = serviceClient();
  const { site, info } = await currentSite(db);
  const settings = profileSettings(info.profile);
  if (!site.ai_enabled) throw new ApiError(503, "ai_unavailable", "Ask is not available right now");
  const slugs = new Set([...site.finished, ...site.reading_now, ...site.up_next].map((b) => b.slug));
  const answer = await runAsk({
    db, ownerId: info.ownerId, timeZone: info.timeZone, capUsd: settings.ai_daily_cap_usd, surface: "public",
    library: publicLibraryText(site), knownSlugs: slugs, input,
  });
  return { status: 200, body: answer };
};

export { localDay };
