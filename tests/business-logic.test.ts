import { describe, it, expect } from "vitest";
import {
  calculateInitialFollowupDue,
  isEntryFollowupDue,
  applyFollowupAction,
  calculateStreak,
  calculateChecklistStreak,
  buildSavedSearchUrl,
} from "../src/lib/business-logic";

describe("Follow-up scheduling and due-list logic", () => {
  it("schedules initial follow-up if channel has follow-up enabled", () => {
    // 3 days after applied_on
    expect(calculateInitialFollowupDue("2026-11-28", true, 3)).toBe("2026-12-01");
    // false when hasFollowup is false
    expect(calculateInitialFollowupDue("2026-11-28", false, 3)).toBeNull();
  });

  it("evaluates due-list correctly (overdue items roll over, never disappear)", () => {
    const entry = {
      status: "applied",
      followUpDue: "2026-12-01",
      followUpsDone: 0,
    };
    const maxFollowups = 2;

    // Before due date
    expect(isEntryFollowupDue(entry, maxFollowups, "2026-11-30")).toBe(false);

    // Exactly on due date
    expect(isEntryFollowupDue(entry, maxFollowups, "2026-12-01")).toBe(true);

    // Overdue by 3 days: rolls over, still due
    expect(isEntryFollowupDue(entry, maxFollowups, "2026-12-04")).toBe(true);

    // If max follow-ups already reached
    expect(
      isEntryFollowupDue({ ...entry, followUpsDone: 2 }, maxFollowups, "2026-12-04")
    ).toBe(false);

    // If status is not 'applied'
    expect(
      isEntryFollowupDue({ ...entry, status: "replied" }, maxFollowups, "2026-12-04")
    ).toBe(false);
  });

  it("handles 'followed_up' action: first follow-up reschedules, second stops", () => {
    const config = { followupMax: 2, followupGapDays: 4 };

    // Action 1: First follow-up done on 2026-12-01
    const entry0 = {
      status: "applied",
      followUpDue: "2026-12-01",
      followUpsDone: 0,
    };
    const res1 = applyFollowupAction(entry0, "followed_up", config, "2026-12-01");

    expect(res1.status).toBe("applied");
    expect(res1.followUpsDone).toBe(1);
    // Gap of 4 days: 2026-12-01 + 4 days = 2026-12-05
    expect(res1.followUpDue).toBe("2026-12-05");
    expect(res1.createLog).toBe(true);

    // Action 2: Second follow-up done on 2026-12-05
    const entry1 = {
      status: "applied",
      followUpDue: "2026-12-05",
      followUpsDone: 1,
    };
    const res2 = applyFollowupAction(entry1, "followed_up", config, "2026-12-05");

    expect(res2.status).toBe("applied");
    expect(res2.followUpsDone).toBe(2);
    // Reached max (2), so followUpDue is cleared
    expect(res2.followUpDue).toBeNull();
    expect(res2.createLog).toBe(true);
  });

  it("handles 'got_reply' action: marks replied and clears follow-up", () => {
    const config = { followupMax: 2, followupGapDays: 4 };
    const entry = {
      status: "applied",
      followUpDue: "2026-12-01",
      followUpsDone: 0,
    };
    const res = applyFollowupAction(entry, "got_reply", config, "2026-12-01");

    expect(res.status).toBe("replied");
    expect(res.followUpDue).toBeNull();
    expect(res.createLog).toBe(false);
  });

  it("handles 'drop' action: marks dropped and clears follow-up", () => {
    const config = { followupMax: 2, followupGapDays: 4 };
    const entry = {
      status: "applied",
      followUpDue: "2026-12-01",
      followUpsDone: 1,
    };
    const res = applyFollowupAction(entry, "drop", config, "2026-12-01");

    expect(res.status).toBe("dropped");
    expect(res.followUpDue).toBeNull();
    expect(res.createLog).toBe(false);
  });
});

describe("Streak calculations", () => {
  it("calculates application streak correctly according to business rules", () => {
    const today = "2026-11-28";
    const target = 25;

    // Case 1: Yesterday hit target, today in progress (does not break streak)
    const counts1 = {
      "2026-11-26": 25,
      "2026-11-27": 30,
      "2026-11-28": 5, // today
    };
    expect(calculateStreak(counts1, target, today)).toBe(2);

    // Case 2: Today also hit target
    const counts2 = {
      "2026-11-26": 25,
      "2026-11-27": 30,
      "2026-11-28": 25, // today
    };
    expect(calculateStreak(counts2, target, today)).toBe(3);

    // Case 3: Yesterday missed target, today in progress
    const counts3 = {
      "2026-11-26": 25,
      "2026-11-27": 10, // missed
      "2026-11-28": 5,
    };
    expect(calculateStreak(counts3, target, today)).toBe(0);

    // Case 4: Yesterday missed target, but today already hit target
    const counts4 = {
      "2026-11-26": 25,
      "2026-11-27": 10,
      "2026-11-28": 25, // hit today
    };
    expect(calculateStreak(counts4, target, today)).toBe(1);
  });

  it("calculates checklist streak correctly", () => {
    const today = "2026-11-28";

    // Completed today and yesterday
    expect(
      calculateChecklistStreak(new Set(["2026-11-27", "2026-11-28"]), today)
    ).toBe(2);

    // Completed yesterday, not yet today (does not break streak)
    expect(
      calculateChecklistStreak(
        new Set(["2026-11-25", "2026-11-26", "2026-11-27"]),
        today
      )
    ).toBe(3);

    // Missed yesterday and today
    expect(calculateChecklistStreak(new Set(["2026-11-26"]), today)).toBe(0);
  });
});

describe("Saved search URL builder", () => {
  it("encodes Google boolean searches properly", () => {
    const query = 'site:jobs.lever.co "associate software engineer" (Bangalore OR India)';
    const url = buildSavedSearchUrl("google", query);
    expect(url).toBe(
      `https://www.google.com/search?q=${encodeURIComponent(query)}`
    );
  });

  it("encodes LinkedIn jobs keywords properly", () => {
    const query = 'software engineer react';
    const url = buildSavedSearchUrl("linkedin_jobs", query);
    expect(url).toBe(
      `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(query)}`
    );
  });

  it("formats LinkedIn hashtag properly without leading #", () => {
    const url = buildSavedSearchUrl("linkedin_hashtag", "#hiring");
    expect(url).toBe("https://www.linkedin.com/feed/hashtag/hiring/");
  });

  it("keeps raw URLs untouched", () => {
    const url = "https://www.reddit.com/r/developersIndia/";
    expect(buildSavedSearchUrl("url", url)).toBe(url);
  });
});

