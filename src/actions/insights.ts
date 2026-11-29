"use server";

import { db } from "@/db";
import { entries, channels, followupLog, settings, checklistItems, checklistLog } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { todayIST, addDaysIST, diffDaysIST } from "@/lib/date";
import { and, asc, desc, eq, gte, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

export interface BreakdownRow {
  label: string;
  applied: number;
  responded: number;
  interviews: number;
  offers: number;
}

export interface ChannelBreakdownRow extends BreakdownRow {
  channelId: number;
  card: string;
  countsAsApplication: boolean;
}

export interface InsightsData {
  range: number;
  today: string;
  dailyTarget: number;
  /** Day-by-day series for the chart (oldest first). */
  daily: { date: string; applied: number; followups: number }[];
  totals: {
    applied: number;
    avgPerDay: number;
    followupsTaken: number;
    daysAtTarget: number;
    bestDay: { date: string; count: number } | null;
  };
  funnel: { applied: number; responded: number; interviews: number; offers: number };
  byChannel: ChannelBreakdownRow[];
  byResume: BreakdownRow[];
  byFoundVia: BreakdownRow[];
  followupEffect: {
    withFollowup: { total: number; responded: number };
    withoutFollowup: { total: number; responded: number };
  };
  checklist: {
    dates: string[];
    items: { id: number; name: string; days: boolean[]; doneCount: number }[];
  };
}

const RANGES = [7, 30, 90, 0] as const;
const CHECKLIST_DAYS = 14;

export async function getInsightsData(rawRange: number = 30): Promise<InsightsData> {
  await requireAuth();

  const range = z.number().int().safeParse(rawRange).success && (RANGES as readonly number[]).includes(rawRange)
    ? rawRange
    : 30;

  const today = todayIST();
  // Start of the selected window. "All time" (0) has no lower bound.
  const rangeStart = range > 0 ? addDaysIST(today, -(range - 1)) : null;
  // The chart never shows more than 90 days.
  const seriesDays = range > 0 ? range : 90;
  const seriesStart = addDaysIST(today, -(seriesDays - 1));

  const inRange: SQL | undefined = rangeStart ? gte(entries.appliedOn, rangeStart) : undefined;

  // Settings
  const [targetRow] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, "daily_target"))
    .limit(1);
  const dailyTarget = typeof targetRow?.value === "number" ? targetRow.value : 25;

  // Daily series
  const appliedByDay = await db
    .select({ date: entries.appliedOn, count: sql<number>`count(*)::int` })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(and(eq(channels.countsAsApplication, true), gte(entries.appliedOn, seriesStart)))
    .groupBy(entries.appliedOn);

  const followupsByDay = await db
    .select({ date: followupLog.doneOn, count: sql<number>`count(*)::int` })
    .from(followupLog)
    .where(and(eq(followupLog.action, "followed_up"), gte(followupLog.doneOn, seriesStart)))
    .groupBy(followupLog.doneOn);

  const appliedMap = new Map(appliedByDay.map((r) => [r.date, Number(r.count)]));
  const followupMap = new Map(followupsByDay.map((r) => [r.date, Number(r.count)]));

  const daily: InsightsData["daily"] = [];
  for (let i = 0; i < seriesDays; i++) {
    const date = addDaysIST(seriesStart, i);
    daily.push({
      date,
      applied: appliedMap.get(date) ?? 0,
      followups: followupMap.get(date) ?? 0,
    });
  }

  // Metric columns shared by every breakdown query.
  const metrics = {
    applied: sql<number>`count(*)::int`,
    responded: sql<number>`(count(*) filter (where ${entries.status} in ('replied','interview','offer','rejected')))::int`,
    interviews: sql<number>`(count(*) filter (where ${entries.status} in ('interview','offer')))::int`,
    offers: sql<number>`(count(*) filter (where ${entries.status} = 'offer'))::int`,
  };

  const channelRows = await db
    .select({
      channelId: channels.id,
      label: channels.name,
      card: channels.card,
      countsAsApplication: channels.countsAsApplication,
      ...metrics,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(inRange)
    .groupBy(channels.id, channels.name, channels.card, channels.countsAsApplication)
    .orderBy(desc(sql`count(*)`), asc(channels.name));

  const byChannel: ChannelBreakdownRow[] = channelRows.map((r) => ({
    channelId: r.channelId,
    label: r.label,
    card: r.card,
    countsAsApplication: r.countsAsApplication,
    applied: Number(r.applied),
    responded: Number(r.responded),
    interviews: Number(r.interviews),
    offers: Number(r.offers),
  }));

  const resumeExpr = sql<string>`coalesce(${entries.resume}, '(none)')`;
  const resumeRows = await db
    .select({ label: resumeExpr, ...metrics })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(and(eq(channels.countsAsApplication, true), inRange))
    .groupBy(resumeExpr)
    .orderBy(desc(sql`count(*)`));

  const foundViaExpr = sql<string>`coalesce(${entries.foundVia}, '(not tagged)')`;
  const foundViaRows = await db
    .select({ label: foundViaExpr, ...metrics })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(and(eq(channels.countsAsApplication, true), inRange))
    .groupBy(foundViaExpr)
    .orderBy(desc(sql`count(*)`));

  const toBreakdown = (r: {
    label: string;
    applied: number;
    responded: number;
    interviews: number;
    offers: number;
  }): BreakdownRow => ({
    label: r.label,
    applied: Number(r.applied),
    responded: Number(r.responded),
    interviews: Number(r.interviews),
    offers: Number(r.offers),
  });

  // Funnel: only channels that count as applications
  const funnel = byChannel
    .filter((c) => c.countsAsApplication)
    .reduce(
      (acc, c) => ({
        applied: acc.applied + c.applied,
        responded: acc.responded + c.responded,
        interviews: acc.interviews + c.interviews,
        offers: acc.offers + c.offers,
      }),
      { applied: 0, responded: 0, interviews: 0, offers: 0 }
    );

  // Does following up seem to help? (Only for channels that use reminders.)
  const [fu] = await db
    .select({
      withTotal: sql<number>`(count(*) filter (where ${entries.followUpsDone} >= 1))::int`,
      withResponded: sql<number>`(count(*) filter (where ${entries.followUpsDone} >= 1 and ${entries.status} in ('replied','interview','offer')))::int`,
      withoutTotal: sql<number>`(count(*) filter (where ${entries.followUpsDone} = 0))::int`,
      withoutResponded: sql<number>`(count(*) filter (where ${entries.followUpsDone} = 0 and ${entries.status} in ('replied','interview','offer')))::int`,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(and(eq(channels.hasFollowup, true), inRange));

  // Totals
  const followupsTaken = daily.reduce((sum, d) => sum + d.followups, 0);
  const rangeFollowups = range > 0
    ? followupsTaken
    : await db
        .select({ count: sql<number>`count(*)::int` })
        .from(followupLog)
        .where(eq(followupLog.action, "followed_up"))
        .then((rows) => Number(rows[0]?.count ?? 0));

  let daySpan = range;
  if (range === 0) {
    const [first] = await db
      .select({ first: sql<string | null>`min(${entries.appliedOn})` })
      .from(entries);
    daySpan = first?.first ? diffDaysIST(first.first, today) + 1 : 1;
  }
  daySpan = Math.max(1, daySpan);

  const inChartRange = range > 0 ? daily : daily;
  const best = inChartRange.reduce<{ date: string; count: number } | null>(
    (acc, d) => (d.applied > 0 && (!acc || d.applied > acc.count) ? { date: d.date, count: d.applied } : acc),
    null
  );

  // Checklist completion for the last 14 days
  const checklistStart = addDaysIST(today, -(CHECKLIST_DAYS - 1));
  const checklistDates = Array.from({ length: CHECKLIST_DAYS }, (_, i) => addDaysIST(checklistStart, i));
  const items = await db
    .select({ id: checklistItems.id, name: checklistItems.name })
    .from(checklistItems)
    .where(eq(checklistItems.active, true))
    .orderBy(asc(checklistItems.sort), asc(checklistItems.id));
  const logs = await db
    .select({ itemId: checklistLog.itemId, doneOn: checklistLog.doneOn })
    .from(checklistLog)
    .where(gte(checklistLog.doneOn, checklistStart));
  const doneSet = new Set(logs.map((l) => `${l.itemId}|${l.doneOn}`));

  return {
    range,
    today,
    dailyTarget,
    daily,
    totals: {
      applied: funnel.applied,
      avgPerDay: Math.round((funnel.applied / daySpan) * 10) / 10,
      followupsTaken: rangeFollowups,
      daysAtTarget: daily.filter((d) => d.applied >= dailyTarget).length,
      bestDay: best,
    },
    funnel,
    byChannel,
    byResume: resumeRows.map(toBreakdown),
    byFoundVia: foundViaRows.map(toBreakdown),
    followupEffect: {
      withFollowup: { total: Number(fu?.withTotal ?? 0), responded: Number(fu?.withResponded ?? 0) },
      withoutFollowup: { total: Number(fu?.withoutTotal ?? 0), responded: Number(fu?.withoutResponded ?? 0) },
    },
    checklist: {
      dates: checklistDates,
      items: items.map((item) => {
        const days = checklistDates.map((d) => doneSet.has(`${item.id}|${d}`));
        return { id: item.id, name: item.name, days, doneCount: days.filter(Boolean).length };
      }),
    },
  };
}
