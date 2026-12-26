// Stage 1: load everything the run needs to know about the reader.
import type { SupabaseClient } from "@supabase/supabase-js";
import { selectAll } from "../db.ts";
import type { Horizon } from "../periods.ts";
import type { RankingContext } from "./types.ts";

interface SurfacedRow { batch: { horizon: string; period_key: string } | null; reading: { canonical_url: string | null } | null }

/** Every row of a history query. A failed read stops the run (and is retried) rather than letting old articles back in. */
async function history<T>(page: Parameters<typeof selectAll<T>>[0]): Promise<T[]> {
  try {
    return await selectAll<T>(page);
  } catch {
    throw new Error("Could not read the reading history (temporary database error)");
  }
}

export async function loadContext(db: SupabaseClient, ownerId: string, horizon: Horizon, periodKey: string, kind: string, sourceBatchId?: string): Promise<RankingContext> {
  const [{ data: settings }, { data: feedback }, { data: summary }, { data: books }, known, surfaced] = await Promise.all([
    db.from("user_settings").select("*").eq("owner_id", ownerId).maybeSingle(),
    db.from("feedback_events").select("action, scope, text, topics, publisher, created_at, reading_id").eq("owner_id", ownerId).is("deleted_at", null)
      .order("created_at", { ascending: false }).limit(120),
    db.from("preference_summaries").select("version, summary").eq("owner_id", ownerId).order("version", { ascending: false }).limit(1).maybeSingle(),
    db.from("books").select("title").eq("owner_id", ownerId).eq("library_status", "finished").limit(300),
    history<{ canonical_url: string }>((from, to) => db.from("reading_items").select("canonical_url").eq("owner_id", ownerId)
      .in("queue_status", ["saved", "reading", "finished", "archived"]).not("canonical_url", "is", null).order("id").range(from, to)),
    history<SurfacedRow>((from, to) => db.from("recommendation_entries").select("batch:recommendation_batches!inner(horizon, period_key), reading:reading_items!inner(canonical_url)")
      .eq("owner_id", ownerId).order("id").range(from, to).returns<SurfacedRow[]>()),
  ]);
  if (!settings) throw new Error("Owner settings not found");

  // Attach titles to feedback for readable prompt context.
  const readingIds = [...new Set((feedback ?? []).map((f) => f.reading_id).filter((x): x is string => Boolean(x)))];
  const titles = new Map<string, string>();
  if (readingIds.length) {
    const { data: rs } = await db.from("reading_items").select("id, title").in("id", readingIds.slice(0, 200));
    for (const r of rs ?? []) titles.set(r.id, r.title);
  }

  const same: string[] = [];
  const other: string[] = [];
  for (const e of surfaced) {
    const url = e.reading?.canonical_url;
    if (!url) continue;
    // A comparison re-ranks the period's real pool, including what its edition already shows.
    if (kind === "model_comparison" && e.batch?.horizon === horizon && e.batch?.period_key === periodKey) continue;
    if (e.batch?.horizon === horizon) same.push(url);
    else other.push(url);
  }

  const ctx: RankingContext = {
    timeZone: settings.time_zone,
    interests: settings.interests ?? [],
    exclusions: settings.exclusions ?? [],
    lengthPreferences: settings.length_preferences ?? {},
    accessExceptions: settings.access_exceptions ?? [],
    sources: settings.sources ?? [],
    feedback: (feedback ?? []).map((f) => ({
      action: f.action, scope: f.scope, text: f.text, topics: f.topics ?? [], publisher: f.publisher,
      title: f.reading_id ? titles.get(f.reading_id) : undefined, created_at: f.created_at,
    })),
    preferenceSummary: summary?.summary ?? null,
    preferenceVersion: summary?.version ?? null,
    surfacedSameHorizon: [...new Set(same)],
    surfacedOtherHorizons: [...new Set(other)],
    knownUrls: [...new Set(known.map((k) => k.canonical_url))],
    finishedBookTitles: (books ?? []).map((b) => b.title),
  };

  // Alternatives must avoid what earlier versions of this exact period already showed;
  // fill_missing keeps the existing entries and adds to them.
  const { data: batches } = await db.from("recommendation_batches").select("id, version").eq("owner_id", ownerId).eq("horizon", horizon).eq("period_key", periodKey)
    .in("status", ["published", "partial"]).order("version", { ascending: false });
  if (batches?.length) {
    const { data: entries } = await db.from("recommendation_entries")
      .select("reading_id, slot, is_surprise, why_matters, why_fits, evidence_depth, ranking_evidence, previously_suggested, batch_id, reading:reading_items!inner(canonical_url)")
      .in("batch_id", batches.map((b) => b.id));
    const urls = (entries ?? []).map((e) => (e as unknown as { reading: { canonical_url: string | null } }).reading?.canonical_url).filter((u): u is string => Boolean(u));
    if (kind !== "model_comparison") ctx.surfacedSameHorizon = [...new Set([...ctx.surfacedSameHorizon, ...urls])];
    if (kind === "fill_missing") {
      const latest = sourceBatchId ?? batches[0].id;
      ctx.keepEntries = (entries ?? []).filter((e) => e.batch_id === latest).map((e) => ({
        reading_id: e.reading_id, slot: e.slot, is_surprise: e.is_surprise, why_matters: e.why_matters, why_fits: e.why_fits,
        evidence_depth: e.evidence_depth, ranking_evidence: e.ranking_evidence, previously_suggested: e.previously_suggested,
      }));
      ctx.keepUrls = (entries ?? []).filter((e) => e.batch_id === latest).map((e) => (e as unknown as { reading: { canonical_url: string | null } }).reading?.canonical_url).filter((u): u is string => Boolean(u));
    }
  }
  return ctx;
}
