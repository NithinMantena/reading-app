import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";

vi.mock("../src/lib/supabase", () => ({ API_BASE: "", SUPABASE_URL: "", supabase: { auth: { getSession: async () => ({ data: {} }) } } }));
vi.mock("../src/lib/cache", () => ({
  invalidate: () => {},
  useQuery: () => ({
    data: {
      items: [
        { id: "1", title: "The Snowball: Warren Buffett", authors: ["Alice Schroeder"], author_unknown: false, isbn: "9780553805093", edition: null, topics: [], cover_url: null, description: null, recommended_by: null, why_read: null, notes: null, library_status: "finished", archived_at: null, version: 6, created_at: "2023-07-01", updated_at: "2026-09-25" },
        { id: "2", title: "Wish", authors: [], author_unknown: true, isbn: null, edition: null, topics: ["Business"], cover_url: null, description: null, recommended_by: null, why_read: null, notes: null, library_status: "want_to_read", archived_at: null, version: 1, created_at: "2026-01-01", updated_at: "2026-01-01" },
      ],
    },
    refresh: async () => {},
  }),
}));

import { Tidy } from "../src/desk/Tidy";
import { ToastProvider } from "../src/components/Toast";

describe("Tidy details page", () => {
  it("renders the books missing a cover with a lookup button", () => {
    const html = renderToString(createElement(MemoryRouter, null, createElement(ToastProvider, null, createElement(Tidy)))).replace(/<!-- -->/g, "");
    expect(html).toContain("Tidy details");
    expect(html).toContain("No cover (2)");
    expect(html).toContain("No topics (1)");
    expect(html).toContain("The Snowball: Warren Buffett");
    expect(html).toContain("Find on Open Library");
  });
});
