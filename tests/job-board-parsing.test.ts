import { describe, it, expect } from "vitest";

function parseJobBoardLines(text: string): { company: string | null; role: string | null }[] {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  return lines.map((line) => {
    const dashIdx = line.indexOf(" - ");
    if (dashIdx !== -1) {
      return {
        company: line.slice(0, dashIdx).trim() || null,
        role: line.slice(dashIdx + 3).trim() || null,
      };
    }
    return {
      company: line.trim() || null,
      role: null,
    };
  });
}

describe("Job board batch textarea parsing", () => {
  it("parses lines into company and role split on first ' - '", () => {
    const input = "Stripe - Software Engineer\nSwiggy - Backend SDE-1\nRazorpay";
    const res = parseJobBoardLines(input);

    expect(res).toEqual([
      { company: "Stripe", role: "Software Engineer" },
      { company: "Swiggy", role: "Backend SDE-1" },
      { company: "Razorpay", role: null },
    ]);
  });

  it("handles multiple dashes by splitting on the first ' - '", () => {
    const input = "Google - Senior SWE - Infrastructure";
    const res = parseJobBoardLines(input);

    expect(res).toEqual([
      { company: "Google", role: "Senior SWE - Infrastructure" },
    ]);
  });

  it("handles blank lines and empty input", () => {
    expect(parseJobBoardLines("")).toEqual([]);
    expect(parseJobBoardLines("   \n\n  \n  ")).toEqual([]);
  });
});

