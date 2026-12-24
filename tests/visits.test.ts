import { describe, expect, it } from "vitest";
import { visitOf } from "../src/public/visits";

const HOST = "nithins-nightstand.pages.dev";
describe("counting page views", () => {
  it("counts a first page with where the visitor came from, then moves inside the site", () => {
    expect(visitOf("/", null, HOST, false, "https://www.google.com/")).toEqual({ path: "/", from: "https://www.google.com/" });
    expect(visitOf("/books", "/", HOST, false, "https://www.google.com/")).toEqual({ path: "/books", from: `https://${HOST}/` });
  });
  it("never counts the desk, a draft preview, the desk's live preview, a local copy or the same page twice", () => {
    expect(visitOf("/desk/public", null, HOST, false, "")).toBeNull();
    expect(visitOf("/preview/review/focus", null, HOST, false, "")).toBeNull();
    expect(visitOf("/", null, HOST, true, "")).toBeNull();
    expect(visitOf("/", null, "localhost", false, "")).toBeNull();
    expect(visitOf("/books", "/books", HOST, false, "")).toBeNull();
  });
});
