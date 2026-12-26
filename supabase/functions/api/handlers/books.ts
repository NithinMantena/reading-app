import type { Handler } from "../index.ts";
import type { Ctx } from "../../_shared/auth.ts";
import { ApiError } from "../../_shared/http.ts";
import { appLink, fromPgError, likeText, must, pageParams } from "../../_shared/db.ts";
import {
  bad, isUuid, optBool, optDate, optEnum, optInt, optRating, optString, optStringArray, optVersion, reqString,
} from "../../_shared/validate.ts";
import { findCover, serverInit } from "../../_shared/openlibrary.ts";

const LIBRARY_STATUSES = ["want_to_read", "reading", "finished", "stopped", "unknown"] as const;
const SESSION_STATUSES = ["reading", "finished", "stopped", "unknown"] as const;
type LibraryStatus = (typeof LIBRARY_STATUSES)[number];

function normTitle(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function withLink<T extends { id: string }>(b: T): T & { app_link: string } {
  return { ...b, app_link: appLink(`/desk/library/${b.id}`) };
}

async function fetchBook(ctx: Ctx, id: string) {
  if (!isUuid(id)) throw new ApiError(404, "not_found", "Book not found");
  const book = must(await ctx.db.from("books").select("*").eq("owner_id", ctx.ownerId).eq("id", id).maybeSingle(), "Book");
  const { data: sessions } = await ctx.db
    .from("reading_sessions")
    .select("*")
    .eq("owner_id", ctx.ownerId)
    .eq("book_id", id)
    .order("created_at", { ascending: false });
  return withLink({ ...book, sessions: sessions ?? [] });
}

export const list: Handler = async (ctx, _p, _b, url) => {
  const { limit, offset } = pageParams(url);
  const q = url.searchParams.get("q")?.trim();
  const status = optEnum(url.searchParams.get("status") ?? undefined, "status", LIBRARY_STATUSES);
  const topic = url.searchParams.get("topic")?.trim();
  const minRating = url.searchParams.get("min_rating");
  const archived = url.searchParams.get("archived") === "true";
  const sort = url.searchParams.get("sort") ?? "updated";
  const order = url.searchParams.get("order") === "asc";

  let query = ctx.db.from("books_with_latest_session").select("*", { count: "exact" }).eq("owner_id", ctx.ownerId);
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (status) query = query.eq("library_status", status);
  if (topic) query = query.contains("topics", [topic]);
  if (minRating) query = query.gte("rating", Number(minRating));
  if (q) {
    const safe = likeText(q);
    query = query.or(`title.ilike.%${safe}%,authors_text.ilike.%${safe}%`);
  }
  const sortCol: Record<string, string> = {
    updated: "updated_at", created: "created_at", rating: "rating", title: "title", finished: "finished_on", started: "started_on", queue: "queue_rank",
  };
  // Ties (books imported together share timestamps) are broken by id, so paging through the
  // list with offset never skips or repeats a book.
  query = query.order(sortCol[sort] ?? "updated_at", { ascending: order, nullsFirst: false }).order("id", { ascending: true }).range(offset, offset + limit - 1);
  const res = await query;
  if (res.error) throw fromPgError(res.error);
  return { status: 200, body: { items: (res.data ?? []).map(withLink), total: res.count ?? 0, limit, offset } };
};

export const get: Handler = async (ctx, p) => ({ status: 200, body: await fetchBook(ctx, p.id) });

/**
 * Store ISBNs as bare digits (and a final X for ISBN-10), whatever punctuation they arrive
 * with: hyphens, spaces, stray quotes. Anything that isn't recognisably an ISBN is kept as typed.
 */
export function normalizeIsbn(v: string | null): string | null {
  if (v === null) return null;
  const bare = v.replace(/[^0-9Xx]/g, "").toUpperCase();
  return /^(\d{9}[\dX]|\d{13})$/.test(bare) && /^[\s"'0-9Xx-]+$/.test(v) ? bare : v.trim() || null;
}

function bookFields(body: Record<string, unknown>, creating: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const title = creating ? reqString(body.title, "title", 500) : optString(body.title, "title", 500);
  if (title === null) bad("title", "cannot be empty");
  if (title !== undefined) out.title = title;
  const authors = optStringArray(body.authors ?? body.author, "authors");
  if (authors !== undefined) out.authors = authors;
  const unknown = optBool(body.author_unknown, "author_unknown");
  if (unknown !== undefined) out.author_unknown = unknown;
  for (const f of ["isbn", "edition", "cover_url", "description", "recommended_by", "why_read", "notes"] as const) {
    const v = optString(body[f], f, f === "description" || f === "notes" ? 20000 : 1000);
    if (f === "cover_url" && v && !/^https:\/\/[^\s"'<>]+$/i.test(v)) bad("cover_url", "must be an https link");
    if (v !== undefined) out[f] = f === "isbn" ? normalizeIsbn(v) : v;
  }
  const topics = optStringArray(body.topics, "topics");
  if (topics !== undefined) out.topics = topics;
  const status = optEnum(body.library_status ?? body.status, "library_status", LIBRARY_STATUSES);
  if (status !== undefined) out.library_status = status;
  Object.assign(out, publicFields(body));
  if (creating) {
    const hasAuthors = (out.authors as string[] | undefined)?.length;
    if (!hasAuthors && !out.author_unknown) bad("authors", "is required (or set author_unknown: true)");
  }
  return out;
}

/**
 * Public-site fields. The review is written by the owner only; nothing here generates text.
 * review_published (true/false) stamps or clears review_published_at.
 */
export function publicFields(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const hidden = optBool(body.public_hidden, "public_hidden");
  if (hidden !== undefined) out.public_hidden = hidden;
  const fav = optBool(body.favorite, "favorite");
  if (fav !== undefined) out.favorite = fav;
  const headline = optString(body.review_headline, "review_headline", 300);
  if (headline !== undefined) out.review_headline = headline;
  const review = optString(body.review, "review", 20000);
  if (review !== undefined) out.review = review;
  const ideas = optStringArray(body.key_ideas, "key_ideas");
  if (ideas !== undefined) {
    if (ideas.length > 12) bad("key_ideas", "at most 12");
    out.key_ideas = ideas.map((s) => s.trim()).filter(Boolean).map((s) => s.slice(0, 300));
  }
  const pub = optBool(body.review_published, "review_published");
  if (pub !== undefined) out.review_published_at = pub ? new Date().toISOString() : null;
  // review_placeholder is the desk's "Review coming" switch: the public site says his review is
  // on its way, and shows no review text for the book. Saving a draft leaves it on; publishing
  // his review turns it off, unless the switch is sent too. `review_coming` is the same switch.
  const coming = optBool(body.review_coming !== undefined ? body.review_coming : body.review_placeholder, "review_coming");
  if (coming !== undefined) out.review_placeholder = coming;
  else if (pub === true) out.review_placeholder = false;
  const rank = optInt(body.queue_rank, "queue_rank", 1, 100_000);
  if (rank !== undefined) out.queue_rank = rank;
  return out;
}

const FINISH_PRECISIONS = ["day", "month", "year"] as const;

function sessionFields(body: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const s = optDate(body.started_on !== undefined ? body.started_on : body.start_date, "started_on");
  if (s !== undefined) out.started_on = s;
  const f = optDate(body.finished_on !== undefined ? body.finished_on : body.finish_date, "finished_on");
  if (f !== undefined) out.finished_on = f;
  const fp = optEnum(body.finished_precision, "finished_precision", FINISH_PRECISIONS);
  // Without an explicit precision, a changed finish date becomes a real day (database trigger).
  if (fp !== undefined) out.finished_precision = fp;
  const r = optRating(body.rating);
  if (r !== undefined) out.rating = r;
  const n = optString(body.session_notes !== undefined ? body.session_notes : body.what_stayed, "session_notes", 20000);
  if (n !== undefined) out.notes = n;
  const st = optEnum(body.session_status, "session_status", SESSION_STATUSES);
  if (st !== undefined) out.status = st;
  checkSessionDates(out.started_on, out.finished_on);
  return out;
}

/** A read can't finish before it started (the database refuses it too, less clearly). */
export function checkSessionDates(started: unknown, finished: unknown): void {
  if (started && finished && String(finished) < String(started)) {
    bad("finished_on", `the finish date (${finished}) is before the start date (${started}). Change one of them.`);
  }
}

type SessionRow = { id: string; status: string; started_on: string | null; finished_on: string | null };

/**
 * The session a status change with these session fields will write to: the latest one, or
 * null when syncSessionForStatus starts a new one. Mirrors syncSessionForStatus.
 */
export function sessionTarget(latest: SessionRow | null, status: LibraryStatus, patch: Record<string, unknown>): SessionRow | null {
  if (!latest) return null;
  if (status === "want_to_read") return Object.keys(patch).some((k) => k !== "status") ? latest : null;
  if (status === "unknown") return latest;
  if (latest.status === "finished" && status === "reading") return null;
  return latest;
}

/** Check the dates the session will end up with, before anything is written. */
function checkMergedDates(target: SessionRow | null, patch: Record<string, unknown>): void {
  const started = patch.started_on !== undefined ? patch.started_on : target?.started_on ?? null;
  const finished = patch.finished_on !== undefined ? patch.finished_on : target?.finished_on ?? null;
  checkSessionDates(started, finished);
}

/** Find a non-archived book that looks like the same work. */
async function findDuplicate(ctx: Ctx, fields: Record<string, unknown>) {
  if (fields.isbn) {
    const { data } = await ctx.db.from("books").select("*").eq("owner_id", ctx.ownerId).eq("isbn", fields.isbn).is("archived_at", null).limit(1);
    if (data?.length) return data[0];
  }
  const { data } = await ctx.db
    .from("books")
    .select("*")
    .eq("owner_id", ctx.ownerId)
    .is("archived_at", null)
    .ilike("title", String(fields.title));
  const wanted = normTitle(String(fields.title));
  const authors = ((fields.authors as string[]) ?? []).map((a) => a.toLowerCase());
  return (data ?? []).find((b) => {
    if (normTitle(b.title) !== wanted) return false;
    if (!authors.length || !b.authors?.length) return true;
    return b.authors.some((a: string) => authors.includes(a.toLowerCase()));
  });
}

/** Keep the latest reading session consistent with a library status change. */
async function syncSessionForStatus(ctx: Ctx, bookId: string, status: LibraryStatus, extra: Record<string, unknown>) {
  const { data: latest } = await ctx.db
    .from("reading_sessions")
    .select("*")
    .eq("owner_id", ctx.ownerId)
    .eq("book_id", bookId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const patch: Record<string, unknown> = { ...extra };
  delete patch.status;

  if (status === "want_to_read") {
    if (latest && Object.keys(patch).length) {
      const r = await ctx.db.from("reading_sessions").update(patch).eq("owner_id", ctx.ownerId).eq("id", latest.id);
      if (r.error) throw fromPgError(r.error);
    }
    return;
  }
  if (status === "unknown") {
    // Historical record with unknown completion: never invent a session unless dates were given.
    if (latest) {
      const r = await ctx.db.from("reading_sessions").update({ status: "unknown", ...patch }).eq("id", latest.id);
      if (r.error) throw fromPgError(r.error);
    } else if (Object.keys(patch).length) {
      const r = await ctx.db.from("reading_sessions").insert({ owner_id: ctx.ownerId, book_id: bookId, status: "unknown", ...patch });
      if (r.error) throw fromPgError(r.error);
    }
    return;
  }
  const sessionStatus = status as "reading" | "finished" | "stopped";
  // No session yet, or reading again after a finish (a reread): start a new session so
  // earlier dates and ratings are preserved. Stopped -> reading resumes the same session.
  if (!latest || (latest.status === "finished" && sessionStatus === "reading")) {
    const r = await ctx.db.from("reading_sessions").insert({ owner_id: ctx.ownerId, book_id: bookId, status: sessionStatus, ...patch });
    if (r.error) throw fromPgError(r.error);
    return;
  }
  const r = await ctx.db.from("reading_sessions").update({ status: sessionStatus, ...patch }).eq("id", latest.id);
  if (r.error) throw fromPgError(r.error);
}

export const create: Handler = async (ctx, _p, body) => {
  const fields = bookFields(body, true);
  const session = sessionFields(body);
  if (!optBool(body.allow_duplicate, "allow_duplicate")) {
    const dup = await findDuplicate(ctx, fields);
    if (dup) return { status: 200, body: { ...(await fetchBook(ctx, dup.id)), existing: true } };
  }
  const status = (fields.library_status as LibraryStatus | undefined) ??
    (session.finished_on || session.status === "finished" ? "finished" : session.started_on ? "reading" : "want_to_read");
  fields.library_status = status;
  const inserted = must(await ctx.db.from("books").insert({ owner_id: ctx.ownerId, ...fields }).select("*").single(), "Book");
  if (status !== "want_to_read" || Object.keys(session).length) {
    await syncSessionForStatus(ctx, inserted.id, status, session);
  }
  // enrich: find a cover link when the caller has none. It runs after the insert so the
  // duplicate check and the insert stay close together, and a failed or slow lookup never
  // blocks the add.
  if (optBool(body.enrich, "enrich") && !inserted.cover_url) {
    const cover = await findCover({ title: inserted.title, authors: inserted.authors ?? [], isbn: inserted.isbn ?? null }, serverInit(3000, 6000)).catch(() => null);
    if (cover) await ctx.db.from("books").update({ cover_url: cover }).eq("owner_id", ctx.ownerId).eq("id", inserted.id);
  }
  return { status: 201, body: await fetchBook(ctx, inserted.id) };
};

export const patch: Handler = async (ctx, p, body) => {
  const existing = await fetchBook(ctx, p.id);
  const fields = bookFields(body, false);
  const session = sessionFields(body);
  const version = optVersion(body.version);

  // A review can go public on a finished book or one he is reading now (its review page can
  // go up early, as with Chip War); never on a queued, stopped or unknown book.
  if (fields.review_published_at) {
    const status = (fields.library_status as LibraryStatus | undefined) ?? existing.library_status;
    if (status !== "finished" && status !== "reading") throw new ApiError(422, "not_finished", "Only a finished book's or a current read's review can be published");
  }
  // Keep the original publish date when an already-published review is saved again.
  if (fields.review_published_at && existing.review_published_at && body.republish !== true) delete fields.review_published_at;

  // Check the read's dates before writing anything, so a finish date before the start date is
  // refused as a whole instead of marking the book finished and then failing on its session.
  const nextStatus = (fields.library_status as LibraryStatus | undefined) ?? existing.library_status;
  if (fields.library_status !== undefined || Object.keys(session).length) {
    checkMergedDates(sessionTarget((existing.sessions?.[0] as SessionRow | undefined) ?? null, nextStatus, session), session);
  }

  const archive = optBool(body.archived, "archived");
  if (archive === true) fields.archived_at = new Date().toISOString();
  if (archive === false) fields.archived_at = null;

  if (Object.keys(fields).length) {
    let q = ctx.db.from("books").update(fields).eq("owner_id", ctx.ownerId).eq("id", p.id);
    if (version !== undefined) q = q.eq("version", version);
    const res = await q.select("id").maybeSingle();
    if (res.error) throw fromPgError(res.error);
    if (!res.data) throw new ApiError(409, "version_conflict", "Book was modified elsewhere; reload and retry", { current: existing.version });
  } else if (version !== undefined && version !== existing.version) {
    throw new ApiError(409, "version_conflict", "Book was modified elsewhere; reload and retry", { current: existing.version });
  }

  if (fields.library_status !== undefined || Object.keys(session).length) {
    await syncSessionForStatus(ctx, p.id, nextStatus, session);
  }
  return { status: 200, body: await fetchBook(ctx, p.id) };
};

export const remove: Handler = async (ctx, p) => {
  await fetchBook(ctx, p.id);
  const res = await ctx.db.from("books").delete().eq("owner_id", ctx.ownerId).eq("id", p.id);
  if (res.error) throw fromPgError(res.error);
  return { status: 200, body: { deleted: true, id: p.id } };
};

/** Start a new reading session (first read or reread). */
export const createSession: Handler = async (ctx, p, body) => {
  await fetchBook(ctx, p.id);
  const session = sessionFields(body);
  const status = (session.status as string | undefined) ?? (session.finished_on ? "finished" : "reading");
  const inserted = must(
    await ctx.db.from("reading_sessions").insert({ owner_id: ctx.ownerId, book_id: p.id, ...session, status }).select("*").single(),
    "Session",
  );
  const r = await ctx.db.from("books").update({ library_status: status }).eq("owner_id", ctx.ownerId).eq("id", p.id);
  if (r.error) throw fromPgError(r.error);
  return { status: 201, body: { session: inserted, book: await fetchBook(ctx, p.id) } };
};

export const patchSession: Handler = async (ctx, p, body) => {
  if (!isUuid(p.id)) throw new ApiError(404, "not_found", "Session not found");
  const existing = must(
    await ctx.db.from("reading_sessions").select("*").eq("owner_id", ctx.ownerId).eq("id", p.id).maybeSingle(),
    "Session",
  );
  const fields = sessionFields(body);
  const st = optEnum(body.status, "status", SESSION_STATUSES);
  if (st !== undefined) fields.status = st;
  const notes = optString(body.notes, "notes", 20000);
  if (notes !== undefined) fields.notes = notes;
  const merged = { ...existing, ...fields };
  checkSessionDates(merged.started_on, merged.finished_on);
  const version = optVersion(body.version);
  let q = ctx.db.from("reading_sessions").update(fields).eq("owner_id", ctx.ownerId).eq("id", p.id);
  if (version !== undefined) q = q.eq("version", version);
  const res = await q.select("*").maybeSingle();
  if (res.error) throw fromPgError(res.error);
  if (!res.data) throw new ApiError(409, "version_conflict", "Session was modified elsewhere; reload and retry", { current: existing.version });

  // If this is the latest session, mirror its status on the book.
  const { data: latest } = await ctx.db
    .from("reading_sessions").select("id").eq("owner_id", ctx.ownerId).eq("book_id", existing.book_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (latest?.id === p.id && fields.status) {
    const r = await ctx.db.from("books").update({ library_status: fields.status }).eq("owner_id", ctx.ownerId).eq("id", existing.book_id);
    if (r.error) throw fromPgError(r.error);
  }
  return { status: 200, body: { session: res.data, book: await fetchBook(ctx, existing.book_id) } };
};

/** PUT /v1/books/queue-order { ids: [...] }: set the wishlist order (first id = rank 1). */
export const queueOrder: Handler = async (ctx, _p, body) => {
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string") : null;
  if (!ids || !ids.length) bad("ids", "must be a non-empty array of book ids");
  if (ids.length > 2000 || ids.some((id) => !isUuid(id))) bad("ids", "must be book ids");
  if (new Set(ids).size !== ids.length) bad("ids", "must not repeat");
  // Checked 200 ids at a time: the ids go in the request URL, which has a length limit.
  const rankOf = new Map<string, number | null>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await ctx.db.from("books").select("id, queue_rank").eq("owner_id", ctx.ownerId).in("id", ids.slice(i, i + 200));
    if (error) throw fromPgError(error);
    for (const b of (data ?? []) as { id: string; queue_rank: number | null }[]) rankOf.set(b.id, b.queue_rank);
  }
  if (rankOf.size !== ids.length) throw new ApiError(404, "not_found", "Some books were not found");
  // Only write the books whose place changed: moving one book touches the books between its
  // old and new place, not the whole list (one update per book, so a full write was slow).
  for (let i = 0; i < ids.length; i++) {
    if (rankOf.get(ids[i]) === i + 1) continue;
    const r = await ctx.db.from("books").update({ queue_rank: i + 1 }).eq("owner_id", ctx.ownerId).eq("id", ids[i]);
    if (r.error) throw fromPgError(r.error);
  }
  // Keep the rest of the wishlist after the given books, in their current order, so a
  // partial list never leaves two books sharing a rank.
  const given = new Set(ids);
  const rest = await ctx.db.from("books").select("id, queue_rank")
    .eq("owner_id", ctx.ownerId).eq("library_status", "want_to_read").is("archived_at", null)
    .order("queue_rank", { ascending: true, nullsFirst: false }).order("created_at", { ascending: true }).limit(2000);
  if (rest.error) throw fromPgError(rest.error);
  let next = ids.length;
  for (const row of rest.data ?? []) {
    if (given.has(row.id)) continue;
    next += 1;
    if (row.queue_rank === next) continue;
    const r = await ctx.db.from("books").update({ queue_rank: next }).eq("owner_id", ctx.ownerId).eq("id", row.id);
    if (r.error) throw fromPgError(r.error);
  }
  return { status: 200, body: { ok: true, count: ids.length } };
};
