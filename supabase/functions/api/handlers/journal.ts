import type { Handler } from "../index.ts";
import { ApiError } from "../../_shared/http.ts";
import { fromPgError, must, pageParams } from "../../_shared/db.ts";
import { isUuid, optBool, optString, optVersion, reqString } from "../../_shared/validate.ts";

function fields(body: Record<string, unknown>, creating: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const title = creating ? reqString(body.title, "title", 300) : optString(body.title, "title", 300);
  if (title === null) throw new ApiError(422, "validation_failed", "title: cannot be empty");
  if (title !== undefined) out.title = title;
  const text = optString(body.body, "body", 40000);
  if (text !== undefined) out.body = text ?? "";
  if (body.book_id !== undefined) {
    if (body.book_id !== null && (typeof body.book_id !== "string" || !isUuid(body.book_id))) {
      throw new ApiError(422, "validation_failed", "book_id must be a book id or null");
    }
    out.book_id = body.book_id;
  }
  const pub = optBool(body.published, "published");
  if (pub !== undefined) out.published_at = pub ? new Date().toISOString() : null;
  const archived = optBool(body.archived, "archived");
  if (archived !== undefined) out.archived_at = archived ? new Date().toISOString() : null;
  return out;
}

async function checkBook(ctx: Parameters<Handler>[0], bookId: unknown) {
  if (typeof bookId !== "string") return;
  const { data } = await ctx.db.from("books").select("id").eq("owner_id", ctx.ownerId).eq("id", bookId).maybeSingle();
  if (!data) throw new ApiError(404, "not_found", "Linked book not found");
}

export const list: Handler = async (ctx, _p, _b, url) => {
  const { limit, offset } = pageParams(url, 100, 500);
  let q = ctx.db.from("journal_entries").select("*", { count: "exact" }).eq("owner_id", ctx.ownerId);
  q = url.searchParams.get("archived") === "true" ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  const res = await q.order("created_at", { ascending: false }).order("id", { ascending: true }).range(offset, offset + limit - 1);
  if (res.error) throw fromPgError(res.error);
  return { status: 200, body: { items: res.data ?? [], total: res.count ?? 0, limit, offset } };
};

export const get: Handler = async (ctx, p) => {
  if (!isUuid(p.id)) throw new ApiError(404, "not_found", "Entry not found");
  return { status: 200, body: must(await ctx.db.from("journal_entries").select("*").eq("owner_id", ctx.ownerId).eq("id", p.id).maybeSingle(), "Entry") };
};

export const create: Handler = async (ctx, _p, body) => {
  const f = fields(body, true);
  await checkBook(ctx, f.book_id);
  const row = must(await ctx.db.from("journal_entries").insert({ owner_id: ctx.ownerId, ...f }).select("*").single(), "Entry");
  return { status: 201, body: row };
};

export const patch: Handler = async (ctx, p, body) => {
  if (!isUuid(p.id)) throw new ApiError(404, "not_found", "Entry not found");
  const existing = must(await ctx.db.from("journal_entries").select("*").eq("owner_id", ctx.ownerId).eq("id", p.id).maybeSingle(), "Entry");
  const f = fields(body, false);
  await checkBook(ctx, f.book_id);
  if (f.published_at && existing.published_at && body.republish !== true) delete f.published_at;
  const version = optVersion(body.version);
  if (!Object.keys(f).length) return { status: 200, body: existing };
  let q = ctx.db.from("journal_entries").update(f).eq("owner_id", ctx.ownerId).eq("id", p.id);
  if (version !== undefined) q = q.eq("version", version);
  const res = await q.select("*").maybeSingle();
  if (res.error) throw fromPgError(res.error);
  if (!res.data) throw new ApiError(409, "version_conflict", "Entry was modified elsewhere; reload and retry", { current: existing.version });
  return { status: 200, body: res.data };
};

export const remove: Handler = async (ctx, p) => {
  if (!isUuid(p.id)) throw new ApiError(404, "not_found", "Entry not found");
  const res = await ctx.db.from("journal_entries").delete().eq("owner_id", ctx.ownerId).eq("id", p.id).select("id").maybeSingle();
  if (res.error) throw fromPgError(res.error);
  if (!res.data) throw new ApiError(404, "not_found", "Entry not found");
  return { status: 200, body: { deleted: true } };
};
