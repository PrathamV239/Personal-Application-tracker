import { addDaysIST, diffDaysIST } from "./date";

export interface ChannelFollowupConfig {
  hasFollowup: boolean;
  followupFirstDays: number;
  followupGapDays: number;
  followupMax: number;
}

export interface EntryFollowupState {
  status: string;
  followUpDue: string | null;
  followUpsDone: number;
}

/**
 * Follow-up scheduling on insert:
 * If channel has follow-up enabled, due date = applied_on + followup_first_days.
 */
export function calculateInitialFollowupDue(
  appliedOn: string,
  hasFollowup: boolean,
  followupFirstDays: number = 3
): string | null {
  if (!hasFollowup) return null;
  return addDaysIST(appliedOn, followupFirstDays);
}

/**
 * Determines if an entry is in the "Due today" list.
 * Rules from SPEC.md:
 * Entries where status = 'applied', follow_up_due <= todayIST() and follow_ups_done < followup_max.
 * Overdue items stay in the list until acted on (they roll over, never disappear).
 */
export function isEntryFollowupDue(
  entry: EntryFollowupState,
  followupMax: number,
  todayDate: string
): boolean {
  if (entry.status !== "applied") return false;
  if (!entry.followUpDue) return false;
  if (entry.followUpsDone >= followupMax) return false;
  // Overdue or due today: follow_up_due <= todayDate
  return entry.followUpDue <= todayDate;
}

/**
 * Actions on a due item:
 * - Followed up: insert a followup_log row dated today, increment follow_ups_done.
 *   If follow_ups_done < followup_max, set follow_up_due = today + followup_gap_days,
 *   otherwise set it to null.
 * - Got reply: set status = 'replied', clear follow_up_due.
 * - Drop: set status = 'dropped', clear follow_up_due.
 *
 * Any manual status change away from 'applied' clears follow_up_due.
 */
export function applyFollowupAction(
  current: EntryFollowupState,
  action: "followed_up" | "got_reply" | "drop",
  config: { followupMax: number; followupGapDays: number },
  todayDate: string
): {
  status: string;
  followUpDue: string | null;
  followUpsDone: number;
  createLog: boolean;
} {
  if (action === "got_reply") {
    return {
      status: "replied",
      followUpDue: null,
      followUpsDone: current.followUpsDone,
      createLog: false,
    };
  }

  if (action === "drop") {
    return {
      status: "dropped",
      followUpDue: null,
      followUpsDone: current.followUpsDone,
      createLog: false,
    };
  }

  // followed_up
  const newDone = current.followUpsDone + 1;
  const nextDue =
    newDone < config.followupMax
      ? addDaysIST(todayDate, config.followupGapDays)
      : null;

  return {
    status: current.status,
    followUpDue: nextDue,
    followUpsDone: newDone,
    createLog: true,
  };
}

/**
 * Streak calculation:
 * Consecutive days, ending today or yesterday, where the day's total reached daily_target.
 * Today does not break the streak until the day has passed.
 *
 * @param dailyCounts Map of date string (YYYY-MM-DD) -> total applications count on that day
 * @param dailyTarget Target count per day (e.g. 25)
 * @param todayDate IST today string (YYYY-MM-DD)
 */
export function calculateStreak(
  dailyCounts: Record<string, number>,
  dailyTarget: number,
  todayDate: string
): number {
  const yesterday = addDaysIST(todayDate, -1);
  const todayCount = dailyCounts[todayDate] ?? 0;
  const yesterdayCount = dailyCounts[yesterday] ?? 0;

  // If today met target, streak starts from today.
  // If today has not met target yet, today does NOT break streak; streak evaluates ending yesterday.
  let checkDate = todayCount >= dailyTarget ? todayDate : yesterday;

  // If even yesterday didn't meet target and today hasn't met target, streak is 0
  if (dailyCounts[checkDate] === undefined || dailyCounts[checkDate] < dailyTarget) {
    return 0;
  }

  let streak = 0;
  while (true) {
    const count = dailyCounts[checkDate] ?? 0;
    if (count >= dailyTarget) {
      streak++;
      checkDate = addDaysIST(checkDate, -1);
    } else {
      break;
    }
  }

  return streak;
}

/**
 * Checklist item streak:
 * Consecutive days with a checklist_log row ending today or yesterday.
 */
export function calculateChecklistStreak(
  completedDates: Set<string> | string[],
  todayDate: string
): number {
  const datesSet = completedDates instanceof Set ? completedDates : new Set(completedDates);
  const yesterday = addDaysIST(todayDate, -1);

  let checkDate = datesSet.has(todayDate) ? todayDate : yesterday;
  if (!datesSet.has(checkDate)) {
    return 0;
  }

  let streak = 0;
  while (datesSet.has(checkDate)) {
    streak++;
    checkDate = addDaysIST(checkDate, -1);
  }

  return streak;
}

/**
 * Saved search URLs (built in code from kind and text):
 * - google: https://www.google.com/search?q= + encoded text
 * - linkedin_jobs: https://www.linkedin.com/jobs/search/?keywords= + encoded text
 * - linkedin_hashtag: https://www.linkedin.com/feed/hashtag/ + tag without '#'
 * - url: use text as is (used for Reddit pages and anything else)
 */
export function buildSavedSearchUrl(
  kind: "google" | "linkedin_jobs" | "linkedin_hashtag" | "url",
  text: string
): string {
  switch (kind) {
    case "google":
      return `https://www.google.com/search?q=${encodeURIComponent(text)}`;
    case "linkedin_jobs":
      return `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(text)}`;
    case "linkedin_hashtag": {
      const cleanTag = text.trim().replace(/^#/, "");
      return `https://www.linkedin.com/feed/hashtag/${encodeURIComponent(cleanTag)}/`;
    }
    case "url":
    default:
      return text;
  }
}

