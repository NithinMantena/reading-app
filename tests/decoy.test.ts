// The joke pages for admin/config scanners: they render on their own (no payload, no network)
// and never take over a real route.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import Decoy, { DECOY_PATHS } from "../src/public/pages/Decoy";

afterEach(() => vi.restoreAllMocks());

describe("decoy pages", () => {
  it("render a joke and a flag for every decoy path without touching the network", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    for (const p of DECOY_PATHS) {
      const html = renderToString(createElement(MemoryRouter, { initialEntries: [p] }, createElement(Decoy)));
      expect(html).toContain("Access denied");
      expect(html).toMatch(/FLAG\{nightstand_[a-z_]+\}/);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("never shadows a real route", () => {
    const real = ["/desk", "/books", "/reviews", "/up-next", "/journal", "/ask", "/preview", "/library", "/queue", "/discover", "/preferences"];
    for (const p of DECOY_PATHS) {
      expect(real.some((r) => p === r || p.startsWith(`${r}/`))).toBe(false);
    }
  });
});
