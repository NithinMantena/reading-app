// Reading app API — a single Edge Function serving the versioned /v1 contract.
//
// Deployed URL:  https://<project-ref>.supabase.co/functions/v1/api/v1/...
// Auth:          Bearer <Supabase session JWT>  (website)
//                Bearer rap_<integration token>  (OpenClaw bot)
import { authenticate, requireScope, serviceClient, type Ctx, type Scope } from "../_shared/auth.ts";
import { ApiError, CORS_HEADERS, errorResponse, json } from "../_shared/http.ts";
import { withIdempotency, type Result } from "../_shared/idempotency.ts";
import * as books from "./handlers/books.ts";
import * as bookLookup from "./handlers/bookLookup.ts";
import * as readings from "./handlers/readings.ts";
import * as feedback from "./handlers/feedback.ts";
import * as preferences from "./handlers/preferences.ts";
import * as recommendations from "./handlers/recommendations.ts";
import * as jobs from "./handlers/jobs.ts";
import * as tokens from "./handlers/tokens.ts";
import * as transfer from "./handlers/transfer.ts";
import * as booksCsv from "./handlers/booksCsv.ts";
import * as me from "./handlers/me.ts";
import * as config from "./handlers/config.ts";
import * as models from "./handlers/models.ts";
import { loadModelSetup, providerReady } from "../_shared/pipeline/setup.ts";
import * as publicApi from "./handlers/public.ts";
import * as journal from "./handlers/journal.ts";
import * as deskAi from "./handlers/deskAi.ts";
import * as ranking from "./handlers/ranking.ts";
import * as rankScores from "./handlers/rankScores.ts";
import * as rankPlace from "./handlers/rankPlace.ts";
import { createRemoteMcp } from "./mcp.ts";
import { trapFor } from "../_shared/traps.ts";

export type Handler = (
  ctx: Ctx,
  params: Record<string, string>,
  body: Record<string, unknown>,
  url: URL,
  req: Request,
) => Promise<Result>;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  scope: Scope | null;
  idempotent: boolean;
  handler: Handler;
}

const routes: Route[] = [];

function route(method: string, path: string, scope: Scope | null, handler: Handler, opts: { idempotent?: boolean } = {}) {
  const keys: string[] = [];
  const pattern = new RegExp(
    "^" +
      path.replace(/:([a-zA-Z_]+)/g, (_, k) => {
        keys.push(k);
        return "([^/]+)";
      }) +
      "/?$",
  );
  routes.push({ method, pattern, keys, scope, idempotent: opts.idempotent ?? false, handler });
}

// --- Route table ---------------------------------------------------------------------
route("GET", "/v1/me", "read", me.getMe);
route("GET", "/v1/health", null, async (_ctx, _p, _b, url, req) => {
  if (url.searchParams.get("deep") !== "1") return { status: 200, body: { ok: true } };
  // The deep check writes to the database and reports configuration, so it is owner-only.
  requireScope(await authenticate(req, "health"), "read");
  // Deep check: database reachable, scheduler registered, provider present. No personal data.
  const db = serviceClient();
  // Idempotently tell cron where the worker lives (derived from this project's own URL).
  await db.rpc("register_worker_url", { p_url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/worker` });
  const [owner, sched, setup] = await Promise.all([db.from("app_owner").select("github_login").eq("id", 1).maybeSingle(), db.rpc("scheduler_status"), loadModelSetup(db)]);
  const s = (sched.data ?? {}) as { workerRegistered?: boolean; jobs?: { name: string; schedule: string; active: boolean; lastRun: unknown }[]; error?: string };
  return {
    status: 200,
    body: {
      ok: !owner.error && !sched.error,
      db: owner.error ? `error: ${owner.error.message}` : "ok",
      owner: owner.data?.github_login ?? null,
      scheduler: sched.error ? `error: ${sched.error.message}` : { workerRegistered: s.workerRegistered ?? false, jobs: (s.jobs ?? []).map((j) => ({ name: j.name, schedule: j.schedule, active: j.active, lastRun: j.lastRun })), error: s.error },
      provider: providerReady(setup) ? setup.config.provider : null,
      access: setup.keys.typesafe ? "jev" : "text-model",
      search: Deno.env.get("EXA_API_KEY") ? "exa" : Deno.env.get("BRAVE_API_KEY") ? "brave" : "free-sources-only",
    },
  };
});

// Public site (no sign-in). Shaped by _shared/publicSite.ts; never exposes private fields.
route("GET", "/v1/public/site", null, publicApi.site);
route("POST", "/v1/public/ask", null, publicApi.ask);

route("GET", "/v1/books", "read", books.list);
route("PUT", "/v1/books/queue-order", "library:write", books.queueOrder);
route("GET", "/v1/book-lookup", "read", bookLookup.lookup);
route("POST", "/v1/books", "library:write", books.create, { idempotent: true });
route("GET", "/v1/books/:id", "read", books.get);
route("PATCH", "/v1/books/:id", "library:write", books.patch);
route("DELETE", "/v1/books/:id", "admin", books.remove);
route("POST", "/v1/books/:id/sessions", "library:write", books.createSession, { idempotent: true });
route("PATCH", "/v1/reading-sessions/:id", "library:write", books.patchSession);

route("GET", "/v1/journal", "read", journal.list);
route("POST", "/v1/journal", "library:write", journal.create, { idempotent: true });
route("GET", "/v1/journal/:id", "read", journal.get);
route("PATCH", "/v1/journal/:id", "library:write", journal.patch);
route("DELETE", "/v1/journal/:id", "admin", journal.remove);

// "Rank my books": private to the owner; the public routes never read it.
route("GET", "/v1/book-ranking", "read", ranking.get);
route("PUT", "/v1/book-ranking", "library:write", ranking.put);
route("GET", "/v1/book-ranking/waiting", "read", ranking.waiting);
route("GET", "/v1/book-ranking/scores", "read", rankScores.get);
route("POST", "/v1/book-ranking/scores/apply", "admin", rankScores.apply);
route("POST", "/v1/book-ranking/place", "library:write", rankPlace.place);

route("POST", "/v1/ask", "generation", deskAi.ask);
route("GET", "/v1/ai-usage", "read", deskAi.usage);
route("GET", "/v1/public-profile", "read", deskAi.getProfile);
// Changing the public site name and tagline is website-only: a bot token cannot deface the site.
route("PATCH", "/v1/public-profile", "admin", deskAi.patchProfile);

route("GET", "/v1/readings", "read", readings.list);
route("POST", "/v1/readings", "library:write", readings.create, { idempotent: true });
route("GET", "/v1/readings/:id", "read", readings.get);
route("PATCH", "/v1/readings/:id", "library:write", readings.patch);
route("DELETE", "/v1/readings/:id", "admin", readings.remove);

route("GET", "/v1/recommendations", "read", recommendations.get);
route("GET", "/v1/recommendations/archive", "read", recommendations.archive);
route("GET", "/v1/recommendation-entries/:id", "read", recommendations.getEntry);
route("PATCH", "/v1/recommendation-entries/:id", "library:write", recommendations.patchEntry);

route("GET", "/v1/feedback", "read", feedback.list);
route("POST", "/v1/feedback", "feedback:write", feedback.create, { idempotent: true });
route("PATCH", "/v1/feedback/:id", "feedback:write", feedback.patch);
route("DELETE", "/v1/feedback/:id", "feedback:write", feedback.remove);

route("GET", "/v1/preferences", "read", preferences.get);
route("PATCH", "/v1/preferences", "preferences:write", preferences.patch);
route("POST", "/v1/preferences/interests", "preferences:write", preferences.upsertInterest, { idempotent: true });
route("DELETE", "/v1/preferences/interests/:topic", "preferences:write", preferences.removeInterest);
route("GET", "/v1/preference-summary", "read", preferences.summary);

route("POST", "/v1/recommendation-jobs", "generation", jobs.create, { idempotent: true });
route("GET", "/v1/jobs", "read", jobs.list);
route("GET", "/v1/generation-config", "read", config.get);
route("GET", "/v1/model-settings", "admin", models.get);
route("PUT", "/v1/model-settings", "admin", models.put);
route("GET", "/v1/jobs/:id", "read", jobs.get);

route("GET", "/v1/integration-tokens", "admin", tokens.list);
route("POST", "/v1/integration-tokens", "admin", tokens.create);
route("DELETE", "/v1/integration-tokens/:id", "admin", tokens.revoke);

route("GET", "/v1/export", "read", transfer.exportJson);
route("GET", "/v1/export/books.csv", "read", transfer.exportBooksCsv);
// A JSON import can restore every column, so it is website-only.
route("POST", "/v1/import", "admin", transfer.importJson);
route("POST", "/v1/import/books-csv", "library:write", booksCsv.importBooksCsv);

// --- Dispatcher ---------------------------------------------------------------------
function apiPath(url: URL): string {
  // Supabase invokes the function at /api/... ; local dev may use /functions/v1/api/...
  let p = url.pathname.replace(/^\/functions\/v1/, "");
  p = p.replace(/^\/api(?=\/|$)/, "");
  return p || "/";
}

async function handle(req: Request): Promise<Response> {
  const requestId = crypto.randomUUID().slice(0, 8);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });

  try {
    const url = new URL(req.url);
    const path = apiPath(url);
    if (path.length > 512) throw new ApiError(414, "uri_too_long", "Path is too long");
    const candidates = routes.filter((r) => r.pattern.test(path));
    const match = candidates.find((r) => r.method === req.method);
    if (!match) {
      const trap = trapFor(path, req);
      if (trap) return trap;
      if (candidates.length) throw new ApiError(405, "method_not_allowed", `${req.method} not allowed for ${path}`);
      throw new ApiError(404, "not_found", `No route for ${req.method} ${path}`);
    }
    const params: Record<string, string> = {};
    const m = match.pattern.exec(path)!;
    match.keys.forEach((k, i) => {
      try {
        params[k] = decodeURIComponent(m[i + 1]);
      } catch {
        throw new ApiError(400, "invalid_path", "Malformed path");
      }
    });

    let ctx: Ctx | null = null;
    if (match.scope !== null) {
      ctx = await authenticate(req, requestId);
      requireScope(ctx, match.scope);
    }

    // Public routes take small bodies; signed-in routes allow imports up to a few MB.
    const maxBody = match.scope === null ? 32_000 : 6_000_000;
    if (Number(req.headers.get("content-length") ?? 0) > maxBody) throw new ApiError(413, "too_large", "Request body is too large");
    const rawBody = req.method === "GET" || req.method === "DELETE" ? "" : await req.text();
    if (rawBody.length > maxBody) throw new ApiError(413, "too_large", "Request body is too large");
    let body: Record<string, unknown> = {};
    if (rawBody) {
      try {
        body = JSON.parse(rawBody);
      } catch {
        throw new ApiError(400, "invalid_json", "Request body must be valid JSON");
      }
      if (body === null || typeof body !== "object" || Array.isArray(body)) {
        throw new ApiError(400, "invalid_json", "Request body must be a JSON object");
      }
    }

    const run = () => match.handler(ctx as Ctx, params, body, url, req);
    const result = match.idempotent && ctx ? await withIdempotency(ctx, req, rawBody, run) : await run();

    if (result.body instanceof Response) return result.body;
    const headers: Record<string, string> = { "x-request-id": requestId };
    if ((result as { replayed?: boolean }).replayed) headers["idempotent-replayed"] = "true";
    return json(result.body, result.status, headers);
  } catch (err) {
    return errorResponse(err, requestId);
  }
}

// Remote MCP for URL-only connectors (claude.ai / ChatGPT web and mobile):
// /k/<integration token>/mcp, or /mcp with a Bearer token. The token is checked
// here, then again by every API call the tools make.
const remoteMcp = createRemoteMcp(handle);

Deno.serve(async (req: Request) => {
  const remote = /^\/(?:k\/([^/]+)\/)?mcp\/?$/.exec(apiPath(new URL(req.url)));
  if (!remote) return handle(req);
  const requestId = crypto.randomUUID().slice(0, 8);
  try {
    if (Number(req.headers.get("content-length") ?? 0) > 1_000_000) throw new ApiError(413, "too_large", "Request body is too large");
    const token = remote[1] ? decodeURIComponent(remote[1]) : (/^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? "").trim();
    if (!token.startsWith("rap_")) throw new ApiError(401, "invalid_token", "Use a Reading integration token (rap_...)");
    await authenticate(new Request(req.url, { headers: { authorization: `Bearer ${token}` } }), requestId);
    return await remoteMcp(req, token);
  } catch (err) {
    return errorResponse(err, requestId);
  }
});
