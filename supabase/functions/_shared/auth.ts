// Authentication for the /v1 API.
//
// Two principals are accepted, and the owner has two ways to be the first:
//   1. Browser sessions: a Supabase JWT issued after GitHub sign-in. The GitHub login
//      must be app_owner.user_id (pinned at the owner's first sign-in from their GitHub
//      identity, never from editable user_metadata); anyone else gets 403.
//   2. Integration tokens: "rap_..." bearer tokens created from the website for the
//      OpenClaw bot. Only the SHA-256 hash is stored. Tokens carry scopes.
//   3. The owner in his own CMS: "cms_" and the note Cloudflare Access signed for his
//      request there (see cmsAccess.ts). It counts as his signed-in session.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ApiError, sha256Hex } from "./http.ts";
import { CMS_PREFIX, isOwnersCmsNote } from "./cmsAccess.ts";
import { HONEYTOKEN_PREFIX, honeytokenError } from "./traps.ts";

export type Scope = "read" | "library:write" | "feedback:write" | "preferences:write" | "generation" | "admin";
export const ALL_SCOPES: Scope[] = ["read", "library:write", "feedback:write", "preferences:write", "generation", "admin"];
export const DEFAULT_BOT_SCOPES: Scope[] = ["read", "library:write", "feedback:write", "preferences:write", "generation"];

export interface Ctx {
  ownerId: string;
  principal: "session" | "token";
  scopes: Set<Scope>;
  credentialId?: string;
  db: SupabaseClient;
  requestId: string;
  source: "website" | "openclaw";
}

export function serviceClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// The owner login changes only by migration, so one lookup per warm isolate is plenty.
// Once the owner has signed in, app_owner.user_id pins the owner to one auth user; until
// then the user id is not cached, so the first genuine sign-in is seen at once.
let ownerCache: { login: string; userId: string | null; at: number } | null = null;
const OWNER_TTL_MS = 10 * 60_000;

async function ownerRecord(db: SupabaseClient): Promise<{ login: string; userId: string | null }> {
  if (ownerCache && ownerCache.userId && Date.now() - ownerCache.at < OWNER_TTL_MS) return ownerCache;
  const envLogin = Deno.env.get("OWNER_GITHUB_LOGIN");
  const { data } = await db.from("app_owner").select("github_login, user_id").eq("id", 1).maybeSingle();
  const login = (data?.github_login as string | undefined) ?? envLogin;
  if (!login) throw new ApiError(500, "owner_not_configured", "App owner is not configured");
  ownerCache = { login, userId: (data?.user_id as string | null | undefined) ?? null, at: Date.now() };
  return ownerCache;
}

/**
 * The GitHub login of a signed-in user, read from the GitHub identity Supabase stored at
 * sign-in. Never from user_metadata: any signed-in user can rewrite their own metadata.
 */
export function githubLoginOf(user: { identities?: { provider?: string; identity_data?: Record<string, unknown> | null }[] | null }): string {
  const gh = (user.identities ?? []).find((i) => i.provider === "github");
  return String(gh?.identity_data?.user_name ?? gh?.identity_data?.preferred_username ?? "");
}

/** True when this auth user is the app owner: the pinned user id, or (before pinning) the owner's GitHub identity. */
export function isOwnerUser(
  user: { id: string; identities?: { provider?: string; identity_data?: Record<string, unknown> | null }[] | null },
  owner: { login: string; userId: string | null },
): boolean {
  if (owner.userId) return user.id === owner.userId;
  const login = githubLoginOf(user);
  return !!login && login.toLowerCase() === owner.login.toLowerCase();
}

// Verified sessions, keyed by token hash. Verifying a session JWT costs a round trip to
// the Auth server on every request; the browser sends the same token for up to an hour,
// so remember the verdict for a few minutes (never past the token's own expiry).
const sessionCache = new Map<string, { ownerId: string; until: number }>();
const SESSION_TTL_MS = 60_000;
const SESSION_CACHE_MAX = 200;

function jwtExpiryMs(token: string): number | null {
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const exp = (JSON.parse(json) as { exp?: number }).exp;
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

function remember(hash: string, ownerId: string, expiresAt: number | null): void {
  if (sessionCache.size >= SESSION_CACHE_MAX) sessionCache.delete(sessionCache.keys().next().value as string);
  const soon = Date.now() + SESSION_TTL_MS;
  sessionCache.set(hash, { ownerId, until: Math.min(expiresAt ?? soon, soon) });
}

export async function authenticate(req: Request, requestId: string): Promise<Ctx> {
  const header = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(header);
  if (!m) throw new ApiError(401, "unauthenticated", "Missing bearer token");
  const token = m[1].trim();
  if (token.length > 8192) throw new ApiError(401, "unauthenticated", "Bearer token is too long");
  // The decoy token planted in the site's fake .env file: answer with a joke, never a lookup.
  if (token.startsWith(HONEYTOKEN_PREFIX)) throw honeytokenError(req);
  const db = serviceClient();

  if (token.startsWith("rap_")) {
    if (token.length > 100) throw new ApiError(401, "invalid_token", "Integration token is not recognised");
    const hash = await sha256Hex(token);
    const { data: cred } = await db
      .from("integration_credentials")
      .select("id, owner_id, scopes, expires_at, revoked_at")
      .eq("token_hash", hash)
      .maybeSingle();
    if (!cred) throw new ApiError(401, "invalid_token", "Integration token is not recognised");
    if (cred.revoked_at) throw new ApiError(401, "token_revoked", "Integration token has been revoked");
    if (cred.expires_at && new Date(cred.expires_at) < new Date()) {
      throw new ApiError(401, "token_expired", "Integration token has expired");
    }
    // A token only works for the owner's own account.
    const owner = await ownerRecord(db);
    // Fail closed: until the owner is pinned, no token works.
    if (!owner.userId || cred.owner_id !== owner.userId) {
      throw new ApiError(401, "invalid_token", "Integration token is not recognised");
    }
    // Best-effort usage timestamp; never block the request on it.
    db.from("integration_credentials").update({ last_used_at: new Date().toISOString() }).eq("id", cred.id).then(() => {});
    return {
      ownerId: cred.owner_id,
      principal: "token",
      scopes: new Set(cred.scopes as Scope[]),
      credentialId: cred.id,
      db,
      requestId,
      source: "openclaw",
    };
  }

  // Supabase session JWT
  const sessionCtx = (ownerId: string): Ctx => ({
    ownerId,
    principal: "session",
    scopes: new Set(ALL_SCOPES),
    db,
    requestId,
    source: "website",
  });
  const hash = await sha256Hex(token);
  const cached = sessionCache.get(hash);
  if (cached && cached.until > Date.now()) return sessionCtx(cached.ownerId);
  sessionCache.delete(hash);

  if (token.startsWith(CMS_PREFIX)) {
    const [fits, owner] = await Promise.all([isOwnersCmsNote(token.slice(CMS_PREFIX.length)), ownerRecord(db)]);
    // Fail closed: until the owner is pinned, the CMS can't open the library either.
    if (!fits || !owner.userId) throw new ApiError(401, "invalid_session", "Session is invalid or expired");
    remember(hash, owner.userId, jwtExpiryMs(token));
    return sessionCtx(owner.userId);
  }

  const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const [{ data, error }, owner] = await Promise.all([anon.auth.getUser(token), ownerRecord(db)]);
  if (error || !data.user) throw new ApiError(401, "invalid_session", "Session is invalid or expired");
  const user = data.user;
  if (!isOwnerUser(user, owner)) {
    throw new ApiError(403, "not_owner", "This app is private to its owner");
  }
  // Pin the owner's user id the first time they sign in with their GitHub identity.
  if (!owner.userId) {
    await db.from("app_owner").update({ user_id: user.id }).eq("id", 1).is("user_id", null);
    ownerCache = null;
  }

  remember(hash, user.id, jwtExpiryMs(token));
  return sessionCtx(user.id);
}

export function requireScope(ctx: Ctx, scope: Scope): void {
  if (ctx.scopes.has("admin") || ctx.scopes.has(scope)) return;
  throw new ApiError(403, "insufficient_scope", `This action requires the '${scope}' scope`, { scope });
}

/** Generate a new integration token. Returns the plaintext (shown once) and its hash. */
export async function mintToken(): Promise<{ token: string; hash: string; prefix: string }> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let body = "";
  for (const b of bytes) body += alphabet[b % alphabet.length];
  const token = `rap_${body}`;
  return { token, hash: await sha256Hex(token), prefix: token.slice(0, 10) };
}
