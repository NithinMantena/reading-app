import { beforeEach, describe, expect, it } from "vitest";
import { backLabel, cameFrom, notePageChange, resetTrail, savedScroll, saveScroll } from "../src/public/lib/trail";

const titles: Record<string, string> = { focus: "Focus", "chip-war": "Chip War" };
const titleFor = (slug: string) => titles[slug] ?? null;

describe("the back arrow's trail", () => {
  beforeEach(() => resetTrail());

  it("remembers the page a new page was opened from", () => {
    notePageChange("PUSH", "b", { key: "a", path: "/" });
    expect(cameFrom("b")).toEqual({ key: "a", path: "/" });
  });

  it("knows nothing for a page opened directly", () => {
    expect(cameFrom("default")).toBeNull();
    notePageChange("PUSH", "x", null);
    expect(cameFrom("x")).toBeNull();
  });

  it("keeps the origin through a replace and ignores back and forward", () => {
    notePageChange("PUSH", "b", { key: "a", path: "/reviews" });
    notePageChange("REPLACE", "c", { key: "b", path: "/books/focus" });
    expect(cameFrom("c")).toEqual({ key: "a", path: "/reviews" });
    notePageChange("POP", "a", { key: "c", path: "/books/focus" });
    expect(cameFrom("a")).toBeNull();
  });

  it("remembers how far down each page was", () => {
    saveScroll("a", 1834.6);
    saveScroll("b", -4);
    expect(savedScroll("a")).toBe(1835);
    expect(savedScroll("b")).toBe(0);
    expect(savedScroll("c")).toBeNull();
  });

  it("names the page it returns to", () => {
    expect(backLabel("/", titleFor)).toBe("Home");
    expect(backLabel("/books?tier=9", titleFor)).toBe("The shelf");
    expect(backLabel("/reviews", titleFor)).toBe("Reviews");
    expect(backLabel("/up-next/", titleFor)).toBe("Up next");
    expect(backLabel("/journal/some-entry", titleFor)).toBe("Journal");
    expect(backLabel("/books/chip-war", titleFor)).toBe("Chip War");
    expect(backLabel("/books/focus/review", titleFor)).toBe("Review: Focus");
    expect(backLabel("/books/unknown", titleFor)).toBe("Back");
  });
});
