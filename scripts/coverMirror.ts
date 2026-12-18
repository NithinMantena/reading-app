// Build step: copy the Open Library covers that the public site shows into the site itself.
//
// Open Library serves a cover through one or two redirects to an archive.org host that differs
// from image to image, and often takes a second or more. Copies served from the site's own host
// arrive in a fraction of that, over the connection the page already has. The copies are made at
// build time from the live public payload; anything that fails, or a book added after the deploy,
// simply loads from Open Library as before. Never fails the build.
//
// On in CI (GitHub Actions sets CI=true) or with NN_COVER_MIRROR=1; NN_COVER_MIRROR=0 turns it off.
import type { Plugin } from "vite";
import { mirrorFileName, olCoverKey, remoteCover, type CoverMirror } from "../src/public/lib/covers";

type Size = "S" | "M" | "L";
const SIZES: readonly Size[] = ["S", "M", "L"];
export const MIRROR_DIR = "covers/";

export interface MirrorFile {
  fileName: string;
  source: Uint8Array;
}

export interface MirrorOptions {
  /** Base address of the backend, e.g. https://<ref>.supabase.co */
  apiUrl: string;
  fetchImpl?: typeof fetch;
  /** Stop starting new downloads after this long (ms). */
  budgetMs?: number;
  /** Per-request timeout (ms). */
  timeoutMs?: number;
  concurrency?: number;
  /** Stop once this many bytes are held. */
  maxBytes?: number;
  log?: (msg: string) => void;
}

/** Every cover link in a public payload (reading now, up next, finished), once each, Open Library only. */
export function coverLinks(site: unknown): string[] {
  const out = new Set<string>();
  const o = (site ?? {}) as Record<string, unknown>;
  for (const list of ["reading_now", "up_next", "finished"]) {
    const items = Array.isArray(o[list]) ? (o[list] as Array<{ cover_url?: unknown }>) : [];
    for (const b of items) if (typeof b?.cover_url === "string" && olCoverKey(b.cover_url)) out.add(b.cover_url);
  }
  return [...out];
}

/** Width and height of a baseline or progressive JPEG, from its frame header. Null if it isn't one. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    // Start-of-frame markers (C0–CF), except DHT (C4), JPG (C8) and DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
    }
    i += 2 + len;
  }
  return null;
}

async function fetchWithTimeout(fetchImpl: typeof fetch, url: string, timeoutMs: number, init: RequestInit = {}): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: ctrl.signal, redirect: "follow" });
  } finally {
    clearTimeout(timer);
  }
}

/** One cover image, checked to be a real JPEG of some size. Null on any failure. */
async function download(fetchImpl: typeof fetch, url: string, timeoutMs: number): Promise<Uint8Array | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchWithTimeout(fetchImpl, url, timeoutMs);
      if (res.status === 404) return null;
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      const size = jpegSize(bytes);
      return size && size.width >= 8 && size.height >= 8 ? bytes : null;
    } catch {
      // Timeout or network error: one more try.
    }
  }
  return null;
}

/** Downloads the covers of the live public payload. Never throws. */
export async function mirrorCovers(opts: MirrorOptions): Promise<{ manifest: CoverMirror | null; files: MirrorFile[] }> {
  const { apiUrl, fetchImpl = fetch, budgetMs = 120_000, timeoutMs = 20_000, concurrency = 8, maxBytes = 60 * 1024 * 1024, log = () => {} } = opts;
  const started = Date.now();
  let links: string[];
  try {
    const res = await fetchWithTimeout(fetchImpl, `${apiUrl.replace(/\/$/, "")}/functions/v1/api/v1/public/site`, timeoutMs, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    links = coverLinks(await res.json());
  } catch (e) {
    log(`cover mirror: skipped, the public payload could not be read (${e instanceof Error ? e.message : String(e)})`);
    return { manifest: null, files: [] };
  }

  const jobs = links.flatMap((link) => SIZES.map((size) => ({ link, size, key: olCoverKey(link)! })));
  const files: MirrorFile[] = [];
  const have: Record<string, string> = {};
  let bytes = 0;
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      if (Date.now() - started > budgetMs || bytes > maxBytes) {
        failed++;
        continue;
      }
      const from = remoteCover(job.link, job.size);
      const body = from ? await download(fetchImpl, from, timeoutMs) : null;
      if (!body) {
        failed++;
        continue;
      }
      bytes += body.length;
      files.push({ fileName: `${MIRROR_DIR}${mirrorFileName(job.key, job.size)}`, source: body });
      have[job.key] = (have[job.key] ?? "") + job.size;
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  // Sizes in a fixed order, so the manifest doesn't depend on which download finished first.
  for (const k of Object.keys(have)) have[k] = SIZES.filter((s) => have[k].includes(s)).join("");
  log(`cover mirror: ${Object.keys(have).length} of ${links.length} covers, ${files.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MB in ${((Date.now() - started) / 1000).toFixed(1)} s${failed ? ` (${failed} not copied)` : ""}`);
  return { manifest: files.length ? { dir: MIRROR_DIR, have } : null, files };
}

/** Whether this build should copy covers: in CI or when asked, never for the bundled sample data. */
export function mirrorWanted(env: Record<string, string | undefined>): boolean {
  if (env.NN_COVER_MIRROR === "0" || env.VITE_PUBLIC_FIXTURE === "1") return false;
  if (!/^https?:\/\//.test(env.VITE_SUPABASE_URL ?? "")) return false;
  return env.NN_COVER_MIRROR === "1" || Boolean(env.CI && env.CI !== "false");
}

/**
 * Vite plugin: during a production build, downloads the covers, writes them under covers/ in the
 * output and hands the list to the site as __NN_COVER_MIRROR__ (see src/public/lib/covers.ts).
 * Anywhere else (dev server, tests) the list is null and covers load from their original address.
 */
export function coverMirror(env: Record<string, string | undefined>): Plugin {
  let files: MirrorFile[] = [];
  return {
    name: "nn-cover-mirror",
    async config(_config, { command }) {
      let manifest: CoverMirror | null = null;
      if (command === "build" && mirrorWanted(env)) {
        const result = await mirrorCovers({ apiUrl: env.VITE_SUPABASE_URL!, log: (m) => console.log(m) });
        manifest = result.manifest;
        files = result.files;
      }
      return { define: { __NN_COVER_MIRROR__: JSON.stringify(manifest) } };
    },
    generateBundle() {
      for (const f of files) this.emitFile({ type: "asset", fileName: f.fileName, source: f.source });
    },
  };
}
