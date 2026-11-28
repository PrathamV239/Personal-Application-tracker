import { describe, it, expect } from "vitest";
import { todayIST, addDaysIST, diffDaysIST, formatISTDate } from "../src/lib/date";

describe("todayIST helper", () => {
  it("formats date in Asia/Kolkata time, not UTC", () => {
    // 2026-11-28 19:00:00 UTC is 2026-11-29 00:30:00 IST (+05:30)
    const lateUtcDate = new Date("2026-11-28T19:00:00Z");
    expect(todayIST(lateUtcDate)).toBe("2026-11-29");

    // 2026-11-28 18:00:00 UTC is 2026-11-28 23:30:00 IST (+05:30)
    // Acceptance criterion: "An entry logged at 11:30 PM IST counts for that IST day, not the next."
    const lateNightIstDate = new Date("2026-11-28T18:00:00Z");
    expect(todayIST(lateNightIstDate)).toBe("2026-11-28");

    // 2026-11-28 00:05:00 UTC is 2026-11-28 05:35:00 IST
    const morningUtcDate = new Date("2026-11-28T00:05:00Z");
    expect(todayIST(morningUtcDate)).toBe("2026-11-28");
  });

  it("adds days correctly across month and year boundaries", () => {
    expect(addDaysIST("2026-11-28", 3)).toBe("2026-12-01");
    expect(addDaysIST("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysIST("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDaysIST("2026-11-28", 0)).toBe("2026-11-28");
  });

  it("calculates day differences accurately", () => {
    expect(diffDaysIST("2026-11-28", "2026-12-01")).toBe(3);
    expect(diffDaysIST("2026-12-01", "2026-11-28")).toBe(-3);
    expect(diffDaysIST("2026-11-28", "2026-11-28")).toBe(0);
  });

  it("formats dates into readable string", () => {
    expect(formatISTDate("2026-11-28")).toBe("Nov 28, 2026");
  });
});

