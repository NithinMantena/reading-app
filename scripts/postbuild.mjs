// Finishes the build: a file for every page (scripts/pages.mjs) holding its
// opening frame (src/public/shell.tsx), the sitemap, app.html for the desk
// (public/_redirects shows it at every desk address) and 404.html for anything unknown. The app
// also runs in 404.html, so a book added since this build still opens, only with a 404 status.
// Cloudflare Pages serves books.html at /books and books/focus.html at /books/focus.
// Every copy carries the Content-Security-Policy <meta> that vite.config.ts puts in index.html.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build, loadEnv } from "vite";
import { pageHtml, pagesFor, sitemap } from "./pages.mjs";

// The policy forbids inline scripts, so the build must not contain any.
const html = readFileSync("dist/index.html", "utf8");
if (!html.includes('http-equiv="Content-Security-Policy"')) throw new Error("dist/index.html has no Content-Security-Policy meta");
const inline = [...html.matchAll(/<script\b([^>]*)>/gi)].filter((m) => !/\bsrc=/i.test(m[1]));
if (inline.length) throw new Error(`dist/index.html has ${inline.length} inline <script> tag(s); the CSP would block them`);
// A CSP <meta> turns off Chrome's preload scanner, so a parser-blocking script would hold back
// every request after it (app code, styles, the payload) until it had downloaded and run.
const blocking = [...html.matchAll(/<script\b([^>]*)>/gi)].filter((m) => !/\b(async|defer)\b|type=["']?module/i.test(m[1]));
if (blocking.length) throw new Error(`dist/index.html has ${blocking.length} parser-blocking <script> tag(s); make them async, defer or modules`);
// The desk and 404.html (which can be anything) don't always use the public payload: they leave the
// preload to public/preload.js, which skips desk paths. Neither belongs in a search engine.
const sitePreload = /\s*<link\b[^>]*\bdata-nn-site\b[^>]*>/i;
const bare = html.replace(sitePreload, "").replace("</head>", '  <meta name="robots" content="noindex" />\n  </head>');
writeFileSync("dist/404.html", bare);
writeFileSync("dist/app.html", bare);

/** The public payload, from NN_SITE_JSON (a file, for trying this out) or the live library. Null when it can't be read. */
async function publicSite() {
  const env = { ...loadEnv("production", process.cwd(), "VITE_"), ...process.env };
  try {
    if (env.NN_SITE_JSON) return JSON.parse(readFileSync(env.NN_SITE_JSON, "utf8"));
    if (!/^https?:\/\//.test(env.VITE_SUPABASE_URL ?? "") || env.VITE_PUBLIC_FIXTURE === "1") return null;
    const res = await fetch(`${env.VITE_SUPABASE_URL.replace(/\/$/, "")}/functions/v1/api/v1/public/site`, { signal: AbortSignal.timeout(20_000), headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn(`pages: only the main sections, the library could not be read (${e instanceof Error ? e.message : e})`);
    return null;
  }
}

const site = await publicSite();
const pages = pagesFor(site, (file) => existsSync(`dist/${file}`));
const ROOT = '<div id="root"></div>';
if (!html.includes(ROOT)) throw new Error("dist/index.html has no empty #root");
const shellDir = "node_modules/.nn-shell";
await build({
  configFile: false,
  logLevel: "error",
  resolve: { alias: { "@shared": fileURLToPath(new URL("../supabase/functions/_shared", import.meta.url)) } },
  ssr: { noExternal: true },
  build: { ssr: "src/public/shell.tsx", outDir: shellDir, emptyOutDir: true, copyPublicDir: false, rollupOptions: { output: { entryFileNames: "shell.mjs" } } },
});
const { shellHtml } = await import(pathToFileURL(`${shellDir}/shell.mjs`).href);
// React notes that layout effects don't run outside a browser, which is the point here.
const { error } = console;
console.error = (...a) => (String(a[0]).includes("useLayoutEffect does nothing on the server") ? undefined : error(...a));
for (const page of pages) {
  const file = `dist/${page.path || "index"}.html`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, pageHtml(html, page).replace(ROOT, () => `<div id="root">${shellHtml(page.path)}</div>`));
}
console.error = error;
writeFileSync("dist/sitemap.xml", sitemap(pages));
console.log(`pages: ${pages.length} written`);
