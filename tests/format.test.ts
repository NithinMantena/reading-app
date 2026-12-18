import { describe, expect, it } from "vitest";
import { dayOf, fmtDate } from "../src/lib/format";
import { finishBeforeStart } from "../src/lib/dates";

describe("fmtDate", () => {
  it("shows a plain date as written, whatever the time zone", () => {
    expect(fmtDate("2026-12-17")).toBe(new Date(Date.UTC(2026, 11, 17)).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }));
    expect(fmtDate("2019-01-01", "year")).toBe("2019");
    expect(fmtDate(null)).toBe("—");
  });

  it("shows a timestamp as the day it was where he is, not the UTC day", () => {
    // Published at 9 pm in Chicago on Dec 17 is already Dec 18 in UTC.
    const ts = "2026-12-18T03:00:00.123456+00:00";
    expect(dayOf(ts, "America/Chicago")).toBe("2026-12-17");
    expect(dayOf(ts, "Asia/Kolkata")).toBe("2026-12-18");
    expect(fmtDate(ts, "day", "America/Chicago")).toBe(fmtDate("2026-12-17"));
    expect(fmtDate(ts, "day", "UTC")).toBe(fmtDate("2026-12-18"));
  });
});

describe("finishBeforeStart", () => {
  it("is only true when both dates are known and the finish comes first", () => {
    expect(finishBeforeStart("2026-03-01", "2026-02-28")).toBe(true);
    expect(finishBeforeStart("2026-03-01", "2026-03-01")).toBe(false);
    expect(finishBeforeStart("2026-03-01", null)).toBe(false);
    expect(finishBeforeStart(null, "2026-01-01")).toBe(false);
  });
});
