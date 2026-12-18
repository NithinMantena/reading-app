// GitHub Pages serves 404.html for unknown paths; copying index.html there lets
// the BrowserRouter handle deep links such as /reading-app/library/<id>.
// The main public sections also get a real index.html, so a shared link to them
// loads with a 200 status (search engines and link previews skip 404 pages).
// Every copy carries the Content-Security-Policy <meta> that vite.config.ts puts in index.html.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// The policy forbids inline scripts, so the build must not contain any.
const html = readFileSync("dist/index.html", "utf8");
if (!html.includes('http-equiv="Content-Security-Policy"')) throw new Error("dist/index.html has no Content-Security-Policy meta");
const inline = [...html.matchAll(/<script\b([^>]*)>/gi)].filter((m) => !/\bsrc=/i.test(m[1]));
if (inline.length) throw new Error(`dist/index.html has ${inline.length} inline <script> tag(s); the CSP would block them`);
// 404.html also serves the desk, which doesn't use the public payload: it leaves the preload to
// public/preload.js, which skips desk paths.
const sitePreload = /\s*<link\b[^>]*\bdata-nn-site\b[^>]*>/i;
writeFileSync("dist/404.html", html.replace(sitePreload, ""));
for (const dir of ["books", "reviews", "up-next", "journal", "ask", "books/chip-war/review"]) {
  mkdirSync(`dist/${dir}`, { recursive: true });
  copyFileSync("dist/index.html", `dist/${dir}/index.html`);
}
