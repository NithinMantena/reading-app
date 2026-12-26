// Owner-only AI: the desk's "ask my library" (sees private notes and the whole wishlist) and
// today's spend against the shared daily cap.
import type { Handler } from "../index.ts";
import { ApiError } from "../../_shared/http.ts";
import { parseAsk, runAsk } from "../../_shared/ask.ts";
import { capDay } from "../../_shared/pipeline/budget.ts";
import { profileSettings, slugify } from "../../_shared/publicSite.ts";
import { isUuid } from "../../_shared/validate.ts";
import { HOME_SECTION_IDS } from "../../_shared/publicTypes.ts";

interface Row {
  id: string; title: string; authors: string[] | null; library_status: string; rating: number | null;
  started_on: string | null; finished_on: string | null; topics: string[] | null; why_read: string | null;
  recommended_by: string | null; notes: string | null; session_notes: string | null; review: string | null;
  review_headline: string | null; queue_rank: number | null; public_hidden: boolean | null;
}

const clip = (s: string | null | undefined, n: number) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

export function deskLibraryText(rows: Row[], slugOf: (r: Row) => string): string {
  const order: Record<string, number> = { reading: 0, finished: 1, want_to_read: 2, stopped: 3, unknown: 4 };
  const sorted = [...rows].sort((a, b) => (order[a.library_status] ?? 9) - (order[b.library_status] ?? 9)
    || (a.library_status === "want_to_read" ? (a.queue_rank ?? 1e9) - (b.queue_rank ?? 1e9) : (b.finished_on ?? "").localeCompare(a.finished_on ?? "")));
  return sorted.map((r) => {
    const bits = [
      `[${slugOf(r)}] ${r.title} by ${(r.authors ?? []).join(", ") || "unknown"}`,
      `status ${r.library_status}${r.library_status === "want_to_read" && r.queue_rank ? ` #${r.queue_rank}` : ""}`,
      r.finished_on ? `finished ${r.finished_on}` : r.started_on ? `started ${r.started_on}` : "",
      r.rating !== null && r.rating !== undefined ? `rating ${r.rating}/10` : "",
      r.topics?.length ? `topics ${r.topics.join(", ")}` : "",
      r.public_hidden ? "hidden from public site" : "",
    ].filter(Boolean).join("; ");
    const extra = [
      r.why_read ? `why: ${clip(r.why_read, 300)}` : "",
      r.recommended_by ? `recommended by: ${clip(r.recommended_by, 120)}` : "",
      r.notes ? `notes: ${clip(r.notes, 600)}` : "",
      r.session_notes ? `thoughts: ${clip(r.session_notes, 600)}` : "",
      r.review_headline || r.review ? `review: ${clip([r.review_headline, r.review].filter(Boolean).join(" — "), 800)}` : "",
    ].filter(Boolean);
    return `- ${bits}${extra.length ? `\n  ${extra.join("\n  ")}` : ""}`;
  }).join("\n");
}

async function settingsFor(ctx: Parameters<Handler>[0]) {
  const { data } = await ctx.db.from("user_settings").select("time_zone, public_profile").eq("owner_id", ctx.ownerId).maybeSingle();
  return { timeZone: data?.time_zone || "America/Chicago", profile: profileSettings(data?.public_profile) };
}

export const ask: Handler = async (ctx, _p, body) => {
  const input = parseAsk(body);
  const { timeZone, profile } = await settingsFor(ctx);
  const { data, error } = await ctx.db.from("books_with_latest_session")
    .select("id,title,authors,library_status,rating,started_on,finished_on,topics,why_read,recommended_by,notes,session_notes,review,review_headline,queue_rank,public_hidden")
    .eq("owner_id", ctx.ownerId).is("archived_at", null).limit(1500);
  if (error) throw new ApiError(500, "database_error", "Could not load the library");
  const rows = (data ?? []) as Row[];
  const used = new Set<string>();
  const slugs = new Map<string, string>();
  for (const r of rows) {
    const base = slugify(r.title);
    let s = base;
    for (let i = 2; used.has(s); i++) s = `${base}-${i}`;
    used.add(s);
    slugs.set(r.id, s);
  }
  const answer = await runAsk({
    db: ctx.db, ownerId: ctx.ownerId, timeZone, capUsd: profile.ai_daily_cap_usd, surface: "desk",
    library: deskLibraryText(rows, (r) => slugs.get(r.id)!), knownSlugs: used, input,
  });
  // Map slugs back to ids so the desk can link to its own book pages.
  const byslug = new Map([...slugs].map(([id, s]) => [s, id]));
  return { status: 200, body: { ...answer, book_ids: answer.books.map((s) => byslug.get(s)).filter(Boolean) } };
};

export const usage: Handler = async (ctx) => {
  const { timeZone, profile } = await settingsFor(ctx);
  const day = capDay(timeZone);
  const { data } = await ctx.db.from("ai_usage").select("surface,status,usd,reserved_usd").eq("owner_id", ctx.ownerId).eq("day", day);
  const rows = (data ?? []) as { surface: string; status: string; usd: number; reserved_usd: number }[];
  const spent = rows.reduce((s, r) => s + Number(r.status === "reserved" ? r.reserved_usd : r.usd), 0);
  return {
    status: 200,
    body: {
      day, time_zone: timeZone, cap_usd: profile.ai_daily_cap_usd, spent_usd: Math.round(spent * 10000) / 10000,
      questions: { public: rows.filter((r) => r.surface === "public").length, desk: rows.filter((r) => r.surface === "desk").length },
      discovery_runs: rows.filter((r) => r.surface === "discovery").length,
      public_enabled: profile.ai_public_enabled,
    },
  };
};

/** PATCH /v1/public-profile: name, tagline, ai_public_enabled, ai_daily_cap_usd (max 5), home_lead_book_id, home_review_book_id (a book id or null for automatic), home_sections (the home page's sections in order, each { id, shown }). */
export const patchProfile: Handler = async (ctx, _p, body) => {
  const { profile } = await settingsFor(ctx);
  const next = { ...profile };
  if (typeof body.name === "string") next.name = body.name;
  if (typeof body.tagline === "string") next.tagline = body.tagline;
  if (typeof body.ai_public_enabled === "boolean") next.ai_public_enabled = body.ai_public_enabled;
  // The home page picks: a book id, or null for automatic.
  for (const key of ["home_lead_book_id", "home_review_book_id"] as const) {
    if (body[key] === undefined) continue;
    if (body[key] === null) { next[key] = null; continue; }
    if (typeof body[key] !== "string" || !isUuid(body[key] as string)) throw new ApiError(422, "validation_failed", `${key} must be a book id or null`);
    const found = await ctx.db.from("books").select("id").eq("owner_id", ctx.ownerId).eq("id", body[key] as string).maybeSingle();
    if (found.error) throw new ApiError(500, "database_error", found.error.message);
    if (!found.data) throw new ApiError(422, "validation_failed", `${key} names a book that is not in your library`);
    next[key] = body[key] as string;
  }
  if (body.home_sections !== undefined) {
    const list = body.home_sections;
    const ok = Array.isArray(list) && list.length <= HOME_SECTION_IDS.length * 2 &&
      list.every((x) => x && typeof x === "object" && (HOME_SECTION_IDS as readonly string[]).includes((x as { id?: unknown }).id as string) && typeof (x as { shown?: unknown }).shown === "boolean");
    if (!ok) throw new ApiError(422, "validation_failed", `home_sections must be a list of { id, shown } with id one of ${HOME_SECTION_IDS.join(", ")}`);
    next.home_sections = list as typeof next.home_sections;
  }
  if (body.ai_daily_cap_usd !== undefined) {
    const cap = Number(body.ai_daily_cap_usd);
    if (!Number.isFinite(cap) || cap < 0 || cap > 5) throw new ApiError(422, "validation_failed", "ai_daily_cap_usd must be between 0 and 5");
    next.ai_daily_cap_usd = cap;
  }
  const clean = profileSettings(next);
  const res = await ctx.db.from("user_settings").update({ public_profile: clean }).eq("owner_id", ctx.ownerId).select("public_profile").maybeSingle();
  if (res.error) throw new ApiError(500, "database_error", res.error.message);
  return { status: 200, body: clean };
};

export const getProfile: Handler = async (ctx) => ({ status: 200, body: (await settingsFor(ctx)).profile });
