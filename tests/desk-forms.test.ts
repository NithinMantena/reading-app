import { describe, expect, it } from "vitest";
import { bookFormProblem, fromBook, toPayload } from "../src/components/BookForm";

describe("Add a book: finish date", () => {
  const finished = { ...fromBook(), title: "Chip War", authors: ["Chris Miller"], library_status: "finished" as const, finished_on: "2026-12-01" };

  it("sends the finish date picked", () => {
    expect(toPayload(finished, "create").finished_on).toBe("2026-12-01");
  });

  it("sends no date when the owner pressed “Finish date unknown” (it used to send today)", () => {
    expect(toPayload({ ...finished, finished_on: null }, "create", "America/Chicago").finished_on).toBeNull();
  });

  it("won't save a finish before the start", () => {
    expect(bookFormProblem({ ...finished, started_on: "2026-12-05" })).toMatch(/finish date is before the start date/);
    expect(bookFormProblem({ ...finished, started_on: "2026-11-05" })).toBeNull();
    // A book being read has no finish date to compare.
    expect(bookFormProblem({ ...finished, library_status: "reading", started_on: "2026-12-05" })).toBeNull();
  });

  it("still needs a title and an author", () => {
    expect(bookFormProblem({ ...finished, title: " " })).toBe("Title is required");
    expect(bookFormProblem({ ...finished, authors: [] })).toMatch(/author/);
    expect(bookFormProblem({ ...finished, authors: [], author_unknown: true })).toBeNull();
  });
});
