"use server";

import { db } from "@/db";
import { channels, entries, settings, followupLog, Channel } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { todayIST, addDaysIST } from "@/lib/date";
import { calculateStreak } from "@/lib/business-logic";
import { getChecklistData, ChecklistItemWithData } from "./checklist";
import { eq, and, sql, asc, isNotNull, lte } from "drizzle-orm";

export interface MainPageData {
  today: string;
  channels: Channel[];
  settings: {
    dailyTarget: number;
    resumes: string[];
    foundViaOptions: string[];
    duplicateLookbackDays: number;
  };
  channelCountsToday: Record<number, number>;
  todayTotal: number;
  openDueCount: number;
  followedUpCountToday: number;
  checklist: ChecklistItemWithData[];
  currentStreak: number;
}

export async function getMainPageData(): Promise<MainPageData> {
  await requireAuth();

  const today = todayIST();

  // 1. Fetch active channels sorted
  const activeChannels = await db
    .select()
    .from(channels)
    .where(eq(channels.active, true))
    .orderBy(asc(channels.sort), asc(channels.id));

  // 2. Fetch settings
  const allSettings = await db.select().from(settings);
  const settingsMap = new Map(allSettings.map((s) => [s.key, s.value]));

  const dailyTarget =
    typeof settingsMap.get("daily_target") === "number"
      ? (settingsMap.get("daily_target") as number)
      : 25;

  const baseResumes = Array.isArray(settingsMap.get("resumes"))
    ? (settingsMap.get("resumes") as string[])
    : ["Java resume", "MERN resume", "Python resume"];

  // Fetch all custom resume names previously used in entries
  const usedResumes = await db
    .selectDistinct({ resume: entries.resume })
    .from(entries)
    .where(isNotNull(entries.resume));

  const allResumesSet = new Set<string>(baseResumes);
  for (const r of usedResumes) {
    if (r.resume && r.resume.trim()) {
      allResumesSet.add(r.resume.trim());
    }
  }
  const resumes = Array.from(allResumesSet);

  const foundViaOptions = Array.isArray(settingsMap.get("found_via_options"))
    ? (settingsMap.get("found_via_options") as string[])
    : [
      "Telegram",
      "WhatsApp",
      "LinkedIn search",
      "Google search",
      "Reddit",
      "Job board alert",
      "Direct",
    ];

  const duplicateLookbackDays =
    typeof settingsMap.get("duplicate_lookback_days") === "number"
      ? (settingsMap.get("duplicate_lookback_days") as number)
      : 90;

  // 3. Channel counts for today
  const todayEntryCounts = await db
    .select({
      channelId: entries.channelId,
      count: sql<number>`count(*)::int`,
    })
    .from(entries)
    .where(eq(entries.appliedOn, today))
    .groupBy(entries.channelId);

  const channelCountsToday: Record<number, number> = {};
  for (const row of todayEntryCounts) {
    channelCountsToday[row.channelId] = Number(row.count);
  }

  // 4. Compute daily total
  let todayTotal = 0;
  for (const ch of activeChannels) {
    const count = channelCountsToday[ch.id] || 0;
    if (ch.countsAsApplication) {
      todayTotal += count;
    }
  }

  // 5. Open follow-ups due count
  const [openDue] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(
      and(
        eq(entries.status, "applied"),
        lte(entries.followUpDue, today),
        sql`${entries.followUpsDone} < ${channels.followupMax}`
      )
    );

  const openDueCount = Number(openDue?.count || 0);

  // 6. Follow-ups done today count (action = 'followed_up')
  const [followedUpToday] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(followupLog)
    .where(
      and(
        eq(followupLog.doneOn, today),
        eq(followupLog.action, "followed_up")
      )
    );

  const followedUpCountToday = Number(followedUpToday?.count || 0);

  // 7. Nightly checklist data
  const checklist = await getChecklistData();

  // 8. Streak calculation: fetch daily counts for past 90 days
  const streakCutoff = addDaysIST(today, -90);
  const pastDailyCounts = await db
    .select({
      date: entries.appliedOn,
      count: sql<number>`count(*)::int`,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(
      and(
        sql`${entries.appliedOn} >= ${streakCutoff}`,
        eq(channels.countsAsApplication, true)
      )
    )
    .groupBy(entries.appliedOn);

  const dailyCountsMap: Record<string, number> = {};
  for (const row of pastDailyCounts) {
    dailyCountsMap[row.date] = Number(row.count);
  }

  const currentStreak = calculateStreak(dailyCountsMap, dailyTarget, today);

  return {
    today,
    channels: activeChannels,
    settings: {
      dailyTarget,
      resumes,
      foundViaOptions,
      duplicateLookbackDays,
    },
    channelCountsToday,
    todayTotal,
    openDueCount,
    followedUpCountToday,
    checklist,
    currentStreak,
  };
}
