// The owner's own CMS (mantena-cms) works on this library as him. It is locked behind Cloudflare
// Access, and passes on the signed note that Access puts on each of his requests. The note is
// checked here from scratch: Cloudflare's signature, the CMS it was made for, its dates, and that
// it names him. Anything that doesn't add up is refused. Nothing here is secret: the first two are
// in the address of the CMS's sign-in page, and the last is a hash of an account number.
import { ApiError, sha256Hex } from "./http.ts";

export const CMS_PREFIX = "cms_";
const TEAM = "https://restless-limit-97c0.cloudflareaccess.com";
const AUDIENCE = "4bcb1e3df72425c5f299fcfb56efb5783e9fedc8005b820050a9b3187540df15";
const OWNER_SUB_SHA256 = "b5a41c57e0c058fe69041af84f92555ad0f64da78196f9bc6cc9192b826754e9";

type AccessKey = JsonWebKey & { kid?: string };
let keys: { at: number; list: AccessKey[] } = { at: 0, list: [] };
const KEYS_TTL_MS = 60 * 60_000;
const KEYS_RETRY_MS = 60_000;

async function keyFor(kid: string): Promise<AccessKey | undefined> {
  const known = keys.list.find((k) => k.kid === kid);
  const age = Date.now() - keys.at;
  // An unknown key id asks Cloudflare again, but at most once a minute.
  if (known ? age < KEYS_TTL_MS : age < KEYS_RETRY_MS) return known;
  const r = await fetch(`${TEAM}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new ApiError(503, "sign_in_unavailable", "Cloudflare's sign-in keys could not be loaded");
  keys = { at: Date.now(), list: ((await r.json()) as { keys?: AccessKey[] }).keys ?? [] };
  return keys.list.find((k) => k.kid === kid);
}

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(bytes(s))) as Record<string, unknown>;

/** True when `jwt` is a current Cloudflare Access note for the CMS that names the owner. */
export async function isOwnersCmsNote(jwt: string, ownerSubHash = OWNER_SUB_SHA256): Promise<boolean> {
  const parts = jwt.split(".");
  if (parts.length !== 3) return false;
  let head, claims, signature;
  try { [head, claims, signature] = [json(parts[0]), json(parts[1]), bytes(parts[2])]; } catch { return false; }
  if (head.alg !== "RS256" || typeof head.kid !== "string") return false;
  const now = Date.now() / 1000;
  if (claims.iss !== TEAM || ![claims.aud].flat().includes(AUDIENCE)) return false;
  if (typeof claims.exp !== "number" || claims.exp <= now) return false;
  if (typeof claims.nbf === "number" && claims.nbf > now + 60) return false;
  if (typeof claims.sub !== "string" || (await sha256Hex(claims.sub)) !== ownerSubHash) return false;
  const jwk = await keyFor(head.kid);
  if (!jwk) return false;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
}
