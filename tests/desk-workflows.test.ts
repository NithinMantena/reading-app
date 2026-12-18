// Pure helpers behind the desk's everyday workflows: quick-jump matching, the Library's state
// in the address, and placing books in the wishlist.
import { describe, expect, it } from "vitest";
import { normalize, rank, scoreItem, scoreWord } from "../src/lib/fuzzy";
import { libraryParams, readLibraryState } from "../src/lib/libraryState";
import { clampPosition, insertAt, moveItem, parsePosition, placementIndex, placementText } from "../src/lib/wishlistOrder";
import { linkIsCurrent } from "../src/components/MoreMenu";

describe("quick jump: fuzzy matching", () => {
  const books = [
    { title: "The Snowball: Warren Buffett and the Business of Life", author: "Alice Schroeder" },
    { title: "Chip War", author: "Chris Miller" },
    { title: "One Hundred Years of Solitude", author: "Gabriel García Márquez" },
    { title: "Shoe Dog", author: "Phil Knight" },
    { title: "The Power Broker", author: "Robert A. Caro" },
    { title: "Snow Crash", author: "Neal Stephenson" },
  ];
  const fields = (b: (typeof books)[number]) => [{ text: b.title }, { text: b.author, weight: 0.85 }];
  const titles = (q: string) => rank(q, books, fields).map((b) => b.title);

  it("finds books by part of a title, ignoring case and accents", () => {
    expect(titles("snowbal")[0]).toMatch(/^The Snowball/);
    expect(titles("CHIP")[0]).toBe("Chip War");
    expect(titles("garcia")[0]).toBe("One Hundred Years of Solitude");
    expect(normalize("García “Márquez”")).toBe('garcia "marquez"');
  });

  it("finds books by author, and by a title word plus an author", () => {
    expect(titles("caro")[0]).toBe("The Power Broker");
    expect(titles("chip miller")).toEqual(["Chip War"]);
  });

  it("matches initials and letters in order, but not scattered ones", () => {
    expect(titles("tpb")[0]).toBe("The Power Broker");
    expect(scoreWord("shdg", "shoe dog")).not.toBeNull();
    expect(scoreWord("zzz", "shoe dog")).toBeNull();
    expect(scoreWord("aeiou", "the power broker")).toBeNull();
  });

  it("ranks a word-start match above a match inside a word", () => {
    // "snow" starts "Snow Crash" and "Snowball" but only starts the title of Snow Crash.
    expect(titles("snow")[0]).toBe("Snow Crash");
    expect(scoreItem("war", [{ text: "Chip War" }])!).toBeGreaterThan(scoreItem("war", [{ text: "The Snowball: Warren Buffett" }])!);
  });

  it("needs every word to match something", () => {
    expect(titles("chip knight")).toEqual([]);
    expect(scoreItem("", [{ text: "anything" }])).toBe(0);
  });

  it("is quick enough for every keystroke over a big library", () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ title: `Book number ${i} about history`, author: `Author ${i % 97}` }));
    const t = performance.now();
    rank("hist 42", many, fields);
    expect(performance.now() - t).toBeLessThan(250);
  });
});

describe("Library: state in the address", () => {
  const read = (qs: string, remembered = {}) => readLibraryState(new URLSearchParams(qs), remembered);

  it("reads tab, view, sort and search from the address", () => {
    expect(read("tab=finished&view=covers&sort=title&q=caro")).toEqual({ tab: "finished", view: "covers", sort: "title", q: "caro", wishlist: false });
  });

  it("falls back to the last tab and view used on this device, then to the defaults", () => {
    expect(read("", { tab: "reading", view: "covers" })).toMatchObject({ tab: "reading", view: "covers", sort: "updated", q: "" });
    expect(read("tab=all", { tab: "reading" }).tab).toBe("all");
    expect(read("tab=bogus&sort=bogus&view=bogus")).toMatchObject({ tab: "all", sort: "updated", view: "table" });
  });

  it("sends the old Want to read tab to the Wishlist, and ignores it as a remembered tab", () => {
    expect(read("tab=want_to_read").wishlist).toBe(true);
    expect(read("", { tab: "want_to_read" })).toMatchObject({ tab: "all", wishlist: false });
  });

  it("writes only what differs from the defaults and keeps other parameters", () => {
    const p = libraryParams({ tab: "finished", view: "table", sort: "updated", q: "" }, new URLSearchParams("add=1&q=old"));
    expect(p.toString()).toBe("add=1&tab=finished");
    expect(libraryParams({ tab: "all", view: "covers", sort: "title", q: "the snowball" }).toString()).toBe("view=covers&sort=title&q=the+snowball");
  });

  it("round-trips", () => {
    const state = { tab: "stopped" as const, view: "covers" as const, sort: "rating" as const, q: "war & peace" };
    expect(readLibraryState(libraryParams(state))).toEqual({ ...state, wishlist: false });
  });
});

describe("Wishlist: positions", () => {
  const list = ["a", "b", "c", "d"].map((id) => ({ id }));
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id).join("");

  it("moves a book up, down, to the top and to a numbered place", () => {
    expect(ids(moveItem(list, 2, 0))).toBe("cabd");
    expect(ids(moveItem(list, 0, 3))).toBe("bcda");
    expect(ids(moveItem(list, 1, 2))).toBe("acbd");
    expect(ids(moveItem(list, 1, 99))).toBe("acdb");
    expect(ids(moveItem(list, 9, 0))).toBe("abcd");
    expect(ids(list)).toBe("abcd");
  });

  it("turns what he typed in Move to… into an index", () => {
    expect(parsePosition("1", 4)).toBe(0);
    expect(parsePosition(" 3 ", 4)).toBe(2);
    expect(parsePosition("12", 4)).toBe(3);
    expect(parsePosition("0", 4)).toBe(0);
    expect(parsePosition("", 4)).toBeNull();
    expect(parsePosition("2.5", 4)).toBeNull();
    expect(parsePosition("-1", 4)).toBeNull();
    expect(clampPosition(Number.NaN, 4)).toBe(1);
  });

  it("puts a new book at the top, a numbered place or the bottom", () => {
    const n = { id: "n" };
    expect(ids(insertAt(list, n, placementIndex({ at: "top" }, list.length)))).toBe("nabcd");
    expect(ids(insertAt(list, n, placementIndex({ at: "position", n: 3 }, list.length)))).toBe("abncd");
    expect(ids(insertAt(list, n, placementIndex({ at: "position", n: 99 }, list.length)))).toBe("abcdn");
    expect(ids(insertAt(list, n, placementIndex({ at: "position", n: Number.NaN }, list.length)))).toBe("abcdn");
    expect(ids(insertAt(list, n, placementIndex({ at: "bottom" }, list.length)))).toBe("abcdn");
  });

  it("moves a book that was already on the list instead of adding it twice", () => {
    expect(ids(insertAt(list, { id: "c" }, 0))).toBe("cabd");
  });

  it("describes where it went", () => {
    expect(placementText(0, 5)).toBe("at the top");
    expect(placementText(2, 5)).toBe("at #3");
    expect(placementText(4, 5)).toBe("at the bottom");
  });
});

describe("More menu", () => {
  it("knows which link is the current page, including #fragment links", () => {
    expect(linkIsCurrent({ to: "/desk/tidy", label: "Tidy" }, "/desk/tidy", "")).toBe(true);
    expect(linkIsCurrent({ to: "/desk/journal", label: "Journal" }, "/desk/journal/abc", "")).toBe(true);
    expect(linkIsCurrent({ to: "/desk/preferences", label: "Preferences", end: true }, "/desk/preferences", "#ai-models")).toBe(true);
    expect(linkIsCurrent({ to: "/desk/preferences#ai-models", label: "AI models" }, "/desk/preferences", "")).toBe(false);
    expect(linkIsCurrent({ to: "/desk/preferences#ai-models", label: "AI models" }, "/desk/preferences", "#ai-models")).toBe(true);
    expect(linkIsCurrent({ to: "https://example.test/", label: "Site", external: true }, "/", "")).toBe(false);
  });
});
