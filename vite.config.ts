import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { coverMirror } from "./scripts/coverMirror";

/**
 * Content-Security-Policy for the built site (it travels with the page, so it goes in a
 * <meta> as the first element of <head>). Only for production builds: the dev server injects
 * inline scripts for hot reload. Pages copied from index.html by scripts/postbuild.mjs inherit it.
 */
export function contentSecurityPolicy(supabaseUrl: string | undefined): string {
  const connect = ["'self'"];
  try {
    if (supabaseUrl) {
      const u = new URL(supabaseUrl);
      connect.push(u.origin, `${u.protocol === "http:" ? "ws" : "wss"}://${u.host}`);
    }
  } catch {
    /* no usable backend address: the site runs on its bundled sample data */
  }
  connect.push("https://openlibrary.org", "https://covers.openlibrary.org");
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob: https:",
    "media-src 'self'",
    `connect-src ${connect.join(" ")}`,
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "worker-src 'self' blob:",
    // The desk's site editor shows the public site in a frame (same site only).
    "frame-src 'self'",
  ].join("; ");
}

/**
 * Address of the public payload, for a <link rel="preload"> in the page, or null without a usable
 * backend. The public pages fetch it first thing; starting it from the HTML saves the wait for
 * the app code. (A Content-Security-Policy <meta> stops Chrome's preload scanner, so nothing in
 * the page may block the parser: public/preload.js is async.)
 */
export function sitePreloadHref(supabaseUrl: string | undefined): string | null {
  try {
    if (!supabaseUrl) return null;
    const u = new URL(supabaseUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.origin}/functions/v1/api/v1/public/site`;
  } catch {
    return null;
  }
}

function securityMeta(supabaseUrl: string | undefined): Plugin {
  const preload = sitePreloadHref(supabaseUrl);
  return {
    name: "nn-security-meta",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (_html, ctx) => [
        { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: contentSecurityPolicy(supabaseUrl) }, injectTo: "head-prepend" },
        { tag: "meta", attrs: { name: "referrer", content: "strict-origin-when-cross-origin" }, injectTo: "head-prepend" },
        // scripts/postbuild.mjs takes this out of 404.html, which also serves the desk.
        ...(preload ? [{ tag: "link", attrs: { rel: "preload", as: "fetch", crossorigin: "anonymous", href: preload, "data-nn-site": "" }, injectTo: "head-prepend" as const }] : []),
        // The typeface nearly every word is set in, asked for up front rather than once the styles are read.
        ...Object.keys(ctx.bundle ?? {}).filter((f) => /familjen-grotesk-latin-wght-normal[^/]*\.woff2$/.test(f))
          .map((f) => ({ tag: "link", attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: "anonymous", href: `/${f}` }, injectTo: "head-prepend" as const })),
      ],
    },
  };
}

/**
 * Libraries that change far less often than the site get chunks of their own, so a visitor's
 * browser keeps them across deploys and only fetches the site's own code again.
 */
export function vendorChunk(id: string): string | undefined {
  const m = /[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)/.exec(id);
  if (!m) return undefined;
  const pkg = m[1].replace(/\\/g, "/");
  if (["react", "react-dom", "scheduler", "react-router", "react-router-dom", "@remix-run/router"].includes(pkg)) return "react";
  if (pkg.startsWith("@supabase/")) return "supabase";
  if (pkg.startsWith("@dnd-kit/")) return "dnd-kit";
  return undefined;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const allEnv = { ...env, ...process.env };
  return {
    plugins: [react(), securityMeta(allEnv.VITE_SUPABASE_URL), coverMirror(allEnv)],
    base: mode === "production" ? process.env.VITE_BASE_PATH ?? "/" : "/",
    build: {
      rollupOptions: { output: { manualChunks: vendorChunk } },
    },
    resolve: {
      alias: {
        "@shared": fileURLToPath(new URL("./supabase/functions/_shared", import.meta.url)),
      },
    },
    server: { port: 5173 },
    test: { environment: "node", include: ["tests/**/*.test.ts"] },
  };
});
