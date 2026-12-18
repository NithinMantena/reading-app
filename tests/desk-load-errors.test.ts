// A desk page whose data can't be loaded says so and offers Try again, instead of showing
// "Loading…" for ever.
import { describe, expect, it, vi } from "vitest";
import { createElement, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const failure = new Error("Network request failed");
const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
vi.mock("../src/lib/supabase", () => ({ API_BASE: "", SUPABASE_URL: "", isConfigured: false, supabase: { auth: { getSession: async () => ({ data: {} }) } } }));
vi.mock("../src/lib/cache", () => ({
  invalidate: () => {},
  mutate: () => {},
  getCached: () => undefined,
  setCached: () => {},
  useQuery: (key: string | null) => ({ data: undefined, error: key ? failure : null, loading: false, refresh: async () => {} }),
}));
vi.mock("../src/auth/AuthProvider", () => ({ useAuth: () => ({ settings: { time_zone: "UTC" } }) }));

import { Wishlist } from "../src/desk/Wishlist";
import { Tidy } from "../src/desk/Tidy";
import { JournalEditor, JournalList } from "../src/desk/Journal";
import { Library } from "../src/views/Library";
import { Queue } from "../src/views/Queue";
import { RankBooks } from "../src/desk/RankBooks";
import { ToastProvider } from "../src/components/Toast";

const render = (el: ReactElement, path = "/", route = "*") =>
  renderToString(createElement(MemoryRouter, { initialEntries: [path] },
    createElement(ToastProvider, null, createElement(Routes, null, createElement(Route, { path: route, element: el }))))).replace(/<!-- -->/g, "");

describe("desk pages that fail to load", () => {
  it.each([
    ["Wishlist", () => render(createElement(Wishlist)), "your wishlist"],
    ["Tidy details", () => render(createElement(Tidy)), "your books"],
    ["Journal", () => render(createElement(JournalList)), "the journal"],
    ["a journal entry", () => render(createElement(JournalEditor), "/journal/abc", "/journal/:id"), "this journal entry"],
    ["Library", () => render(createElement(Library)), "your library"],
    ["Articles", () => render(createElement(Queue)), "your articles"],
    ["Rank my books", () => render(createElement(RankBooks)), "your books"],
  ])("%s shows the error and Try again, not Loading…", (_name, html, what) => {
    const out = html();
    expect(out).toContain(`Couldn’t load ${what}: Network request failed`);
    expect(out).toContain("Try again");
    expect(out).not.toContain("Loading…");
  });
});
