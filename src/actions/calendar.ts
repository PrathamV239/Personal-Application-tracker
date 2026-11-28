"use server";

import { db } from "@/db";
import { entries, channels, followupLog } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { todayIST, addDaysIST } from "@/lib/date";
import { eq, and, sql, gte, lte, lt, gt } from "drizzle-orm";

export interface CalendarDayData {
  date: string; // YYYY-MM-DD
  appliedCount: number; // counts_as_application only
  followedUpCount: number; // action = 'followed_up'
  dueCount: number; // future only: entries where follow_up_due = this date
  hitTarget: boolean;
  // Detail panel data
  applicationsByChannel: {
    channelName: string;
    channelCard: string;
    apps: { company: string | null; role: string | null; resume: string | null }[];
  }[];
  followupsTaken: {
    company: string | null;
    round: number;
    outcome: "followed_up" | "replied" | "dropped";
  }[];
}

export interface CalendarMonthData {
  year: number;
  month: number; // 1-12
  today: string;
  dailyTarget: number;
  days: CalendarDayData[];
  monthTotalApplications: number;
  monthTotalFollowups: number;
  bestDay: { date: string; count: number } | null;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate(); // month is 1-indexed here
}

function firstDayOfWeek(year: number, month: number): number {
  // 0 = Sunday, 6 = Saturday
  return new Date(year, month - 1, 1).getDay();
}

function padDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export async function getCalendarMonthData(
  year?: number,
  month?: number
): Promise<CalendarMonthData> {
  await requireAuth();

  const today = todayIST();
  const [ty, tm] = today.split("-").map(Number);

  const y = year ?? ty;
  const mo = month ?? tm;

  const totalDays = daysInMonth(y, mo);
  const monthStart = padDate(y, mo, 1);
  const monthEnd = padDate(y, mo, totalDays);

  // --- Fetch daily application counts (counts_as_application = true) ---
  const appRows = await db
    .select({
      date: entries.appliedOn,
      count: sql<number>`count(*)::int`,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(
      and(
        gte(entries.appliedOn, monthStart),
        lte(entries.appliedOn, monthEnd),
        eq(channels.countsAsApplication, true)
      )
    )
    .groupBy(entries.appliedOn);

  const appCountByDate: Record<string, number> = {};
  for (const row of appRows) {
    appCountByDate[row.date] = Number(row.count);
  }

  // --- Fetch daily follow-up counts (action = 'followed_up') ---
  const fuRows = await db
    .select({
      date: followupLog.doneOn,
      count: sql<number>`count(*)::int`,
    })
    .from(followupLog)
    .where(
      and(
        gte(followupLog.doneOn, monthStart),
        lte(followupLog.doneOn, monthEnd),
        eq(followupLog.action, "followed_up")
      )
    )
    .groupBy(followupLog.doneOn);

  const fuCountByDate: Record<string, number> = {};
  for (const row of fuRows) {
    fuCountByDate[row.date] = Number(row.count);
  }

  // --- Fetch upcoming follow-ups due this month (future days only) ---
  const dueRows = await db
    .select({
      date: entries.followUpDue,
      count: sql<number>`count(*)::int`,
    })
    .from(entries)
    .where(
      and(
        gt(entries.followUpDue, today),
        gte(entries.followUpDue, monthStart),
        lte(entries.followUpDue, monthEnd),
        eq(entries.status, "applied")
      )
    )
    .groupBy(entries.followUpDue);

  const dueCountByDate: Record<string, number> = {};
  for (const row of dueRows) {
    if (row.date) dueCountByDate[row.date] = Number(row.count);
  }

  // --- Fetch detail data: applications grouped by channel per day ---
  const appDetailRows = await db
    .select({
      date: entries.appliedOn,
      channelName: channels.name,
      channelCard: channels.card,
      company: entries.company,
      role: entries.role,
      resume: entries.resume,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(
      and(
        gte(entries.appliedOn, monthStart),
        lte(entries.appliedOn, monthEnd),
        eq(channels.countsAsApplication, true)
      )
    )
    .orderBy(entries.appliedOn, channels.sort);

  // Group app detail by date and channel
  const appDetailByDate: Record<
    string,
    Record<string, { channelName: string; channelCard: string; apps: { company: string | null; role: string | null; resume: string | null }[] }>
  > = {};
  for (const row of appDetailRows) {
    if (!appDetailByDate[row.date]) appDetailByDate[row.date] = {};
    const key = row.channelName;
    if (!appDetailByDate[row.date][key]) {
      appDetailByDate[row.date][key] = {
        channelName: row.channelName,
        channelCard: row.channelCard,
        apps: [],
      };
    }
    appDetailByDate[row.date][key].apps.push({
      company: row.company,
      role: row.role,
      resume: row.resume,
    });
  }

  // --- Fetch detail data: follow-up actions taken per day ---
  const fuDetailRows = await db
    .select({
      date: followupLog.doneOn,
      action: followupLog.action,
      company: entries.company,
      followUpsDone: entries.followUpsDone,
    })
    .from(followupLog)
    .innerJoin(entries, eq(followupLog.entryId, entries.id))
    .where(
      and(
        gte(followupLog.doneOn, monthStart),
        lte(followupLog.doneOn, monthEnd)
      )
    )
    .orderBy(followupLog.doneOn, followupLog.createdAt);

  const fuDetailByDate: Record<
    string,
    { company: string | null; round: number; outcome: "followed_up" | "replied" | "dropped" }[]
  > = {};
  for (const row of fuDetailRows) {
    if (!fuDetailByDate[row.date]) fuDetailByDate[row.date] = [];
    fuDetailByDate[row.date].push({
      company: row.company,
      round: row.followUpsDone,
      outcome: row.action as "followed_up" | "replied" | "dropped",
    });
  }

  // --- Fetch daily target from settings ---
  const { settings } = await import("@/db/schema");
  const [targetRow] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, "daily_target"));
  const dailyTarget =
    typeof targetRow?.value === "number" ? targetRow.value : 25;

  // --- Build days array ---
  let monthTotalApplications = 0;
  let monthTotalFollowups = 0;
  let bestDay: { date: string; count: number } | null = null;

  const days: CalendarDayData[] = [];
  for (let d = 1; d <= totalDays; d++) {
    const dateStr = padDate(y, mo, d);
    const isFuture = dateStr > today;

    const appliedCount = appCountByDate[dateStr] ?? 0;
    const followedUpCount = fuCountByDate[dateStr] ?? 0;
    const dueCount = isFuture ? (dueCountByDate[dateStr] ?? 0) : 0;

    if (!isFuture) {
      monthTotalApplications += appliedCount;
      monthTotalFollowups += followedUpCount;

      if (bestDay === null || appliedCount > bestDay.count) {
        bestDay = { date: dateStr, count: appliedCount };
      }
    }

    const appDetailObj = appDetailByDate[dateStr] ?? {};
    const applicationsByChannel = Object.values(appDetailObj);
    const followupsTaken = fuDetailByDate[dateStr] ?? [];

    days.push({
      date: dateStr,
      appliedCount,
      followedUpCount,
      dueCount,
      hitTarget: !isFuture && appliedCount >= dailyTarget,
      applicationsByChannel,
      followupsTaken,
    });
  }

  if (bestDay && bestDay.count === 0) bestDay = null;

  return {
    year: y,
    month: mo,
    today,
    dailyTarget,
    days,
    monthTotalApplications,
    monthTotalFollowups,
    bestDay,
  };
}

