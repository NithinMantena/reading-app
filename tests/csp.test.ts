import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "../vite.config";

describe("content security policy", () => {
  it("allows the Supabase API and its realtime socket, and nothing inline for scripts", () => {
    const csp = contentSecurityPolicy("https://abc.supabase.co");
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self';");
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co https://openlibrary.org https://covers.openlibrary.org");
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    // Only this site may be framed (the desk's live preview of the public site).
    expect(csp).toContain("frame-src 'self'");
    // The typeface is the site's own file.
    expect(csp).toContain("font-src 'self'");
    expect(csp).not.toMatch(/googleapis|gstatic/);
    // Review pages play their own silent loops, and nobody else's.
    expect(csp).toContain("media-src 'self';");
  });

  it("still builds a policy without a backend address", () => {
    expect(contentSecurityPolicy(undefined)).toContain("connect-src 'self' https://openlibrary.org");
    expect(contentSecurityPolicy("%VITE_SUPABASE_URL%")).toContain("connect-src 'self' https://openlibrary.org");
  });
});
