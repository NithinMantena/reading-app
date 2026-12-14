import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

/**
 * Content-Security-Policy for the built site (GitHub Pages can't send headers, so it goes in a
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
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    `connect-src ${connect.join(" ")}`,
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "worker-src 'self' blob:",
  ].join("; ");
}

function securityMeta(supabaseUrl: string | undefined): Plugin {
  return {
    name: "nn-security-meta",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: () => [
        { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: contentSecurityPolicy(supabaseUrl) }, injectTo: "head-prepend" },
        { tag: "meta", attrs: { name: "referrer", content: "strict-origin-when-cross-origin" }, injectTo: "head-prepend" },
      ],
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [react(), securityMeta(process.env.VITE_SUPABASE_URL ?? env.VITE_SUPABASE_URL)],
    base: mode === "production" ? process.env.VITE_BASE_PATH ?? "/reading-app/" : "/",
    resolve: {
      alias: {
        "@shared": fileURLToPath(new URL("./supabase/functions/_shared", import.meta.url)),
      },
    },
    server: { port: 5173 },
    test: { environment: "node", include: ["tests/**/*.test.ts"] },
  };
});
