"use server";

import { db } from "@/db";
import { entries, channels, followupLog, Channel, Entry } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { todayIST, addDaysIST } from "@/lib/date";
import { eq, and, sql, lte, gt, desc, asc, ilike } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export interface OpenFollowupItem {
  id: string;
  company: string | null;
  role: string | null;
  contact: string | null;
  appliedOn: string;
  followUpDue: string | null;
  followUpsDone: number;
  followupMax: number;
  followupGapDays: number;
  channelName: string;
  channelCard: string;
}

export interface DoneFollowupItem {
  logId: number;
  entryId: string;
  action: "followed_up" | "replied" | "dropped";
  company: string | null;
  role: string | null;
  contact: string | null;
  channelName: string;
  channelCard: string;
  doneOn: string;
  createdAt: Date;
  followUpsDone: number;
  followupMax: number;
}

export interface FollowupHistoryItem {
  logId: number;
  entryId: string;
  action: "followed_up" | "replied" | "dropped";
  company: string | null;
  role: string | null;
  contact: string | null;
  channelName: string;
  channelCard: string;
  doneOn: string;
  createdAt: Date;
}

/**
 * Returns all data needed for the /followups page
 */
export async function getFollowupsPageData() {
  await requireAuth();

  const today = todayIST();

  // 1. Open items due today or overdue
  const openRows = await db
    .select({
      id: entries.id,
      company: entries.company,
      role: entries.role,
      contact: entries.contact,
      appliedOn: entries.appliedOn,
      followUpDue: entries.followUpDue,
      followUpsDone: entries.followUpsDone,
      followupMax: channels.followupMax,
      followupGapDays: channels.followupGapDays,
      channelName: channels.name,
      channelCard: channels.card,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(
      and(
        eq(entries.status, "applied"),
        lte(entries.followUpDue, today),
        sql`${entries.followUpsDone} < ${channels.followupMax}`
      )
    )
    .orderBy(asc(entries.followUpDue), desc(entries.appliedOn));

  // 2. Items acted on today
  const doneTodayRows = await db
    .select({
      logId: followupLog.id,
      entryId: entries.id,
      action: followupLog.action,
      company: entries.company,
      role: entries.role,
      contact: entries.contact,
      channelName: channels.name,
      channelCard: channels.card,
      doneOn: followupLog.doneOn,
      createdAt: followupLog.createdAt,
      followUpsDone: entries.followUpsDone,
      followupMax: channels.followupMax,
    })
    .from(followupLog)
    .innerJoin(entries, eq(followupLog.entryId, entries.id))
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(eq(followupLog.doneOn, today))
    .orderBy(desc(followupLog.createdAt));

  // 3. Upcoming items for the next 14 days
  const futureLimit = addDaysIST(today, 14);
  const upcomingRows = await db
    .select({
      id: entries.id,
      company: entries.company,
      role: entries.role,
      contact: entries.contact,
      appliedOn: entries.appliedOn,
      followUpDue: entries.followUpDue,
      followUpsDone: entries.followUpsDone,
      followupMax: channels.followupMax,
      followupGapDays: channels.followupGapDays,
      channelName: channels.name,
      channelCard: channels.card,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(
      and(
        eq(entries.status, "applied"),
        gt(entries.followUpDue, today),
        lte(entries.followUpDue, futureLimit)
      )
    )
    .orderBy(asc(entries.followUpDue), desc(entries.appliedOn));

  // 4. Follow-ups done today count (action = 'followed_up' only)
  const [followedUpTodayCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(followupLog)
    .where(
      and(
        eq(followupLog.doneOn, today),
        eq(followupLog.action, "followed_up")
      )
    );

  // Group upcoming by date
  const upcomingByDate: Record<string, typeof upcomingRows> = {};
  for (const row of upcomingRows) {
    if (row.followUpDue) {
      const list = upcomingByDate[row.followUpDue] || [];
      list.push(row);
      upcomingByDate[row.followUpDue] = list;
    }
  }

  // Also fetch list of channels for history filter
  const allChannels = await db
    .select({ id: channels.id, name: channels.name })
    .from(channels)
    .orderBy(asc(channels.sort));

  return {
    today,
    openItems: openRows as OpenFollowupItem[],
    doneItemsToday: doneTodayRows as DoneFollowupItem[],
    upcomingByDate,
    followedUpCountToday: Number(followedUpTodayCount?.count || 0),
    channels: allChannels,
  };
}

/**
 * Returns follow-up action history with optional filters
 */
export async function getFollowupHistory(filters?: {
  startDate?: string;
  endDate?: string;
  company?: string;
  channelId?: number;
  action?: "followed_up" | "replied" | "dropped";
}): Promise<FollowupHistoryItem[]> {
  await requireAuth();

  const conditions = [];

  if (filters?.startDate) {
    conditions.push(sql`${followupLog.doneOn} >= ${filters.startDate}`);
  }
  if (filters?.endDate) {
    conditions.push(sql`${followupLog.doneOn} <= ${filters.endDate}`);
  }
  if (filters?.action) {
    conditions.push(eq(followupLog.action, filters.action));
  }
  if (filters?.channelId) {
    conditions.push(eq(entries.channelId, filters.channelId));
  }
  if (filters?.company && filters.company.trim()) {
    conditions.push(
      ilike(entries.company, `%${filters.company.trim()}%`)
    );
  }

  const query = db
    .select({
      logId: followupLog.id,
      entryId: entries.id,
      action: followupLog.action,
      company: entries.company,
      role: entries.role,
      contact: entries.contact,
      channelName: channels.name,
      channelCard: channels.card,
      doneOn: followupLog.doneOn,
      createdAt: followupLog.createdAt,
    })
    .from(followupLog)
    .innerJoin(entries, eq(followupLog.entryId, entries.id))
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(followupLog.doneOn), desc(followupLog.createdAt));

  return (await query) as FollowupHistoryItem[];
}

/**
 * Executes a follow-up action and records previous state for Undo
 */
export async function actOnFollowup({
  entryId,
  action,
}: {
  entryId: string;
  action: "followed_up" | "got_reply" | "drop";
}) {
  await requireAuth();

  const today = todayIST();

  const [row] = await db
    .select({
      entry: entries,
      channel: channels,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(eq(entries.id, entryId))
    .limit(1);

  if (!row) {
    throw new Error("Entry not found");
  }

  const { entry, channel } = row;

  let newStatus = entry.status;
  let newFollowUpDue: string | null = entry.followUpDue;
  let newFollowUpsDone = entry.followUpsDone;
  let logAction: "followed_up" | "replied" | "dropped" = "followed_up";

  if (action === "followed_up") {
    logAction = "followed_up";
    newFollowUpsDone = entry.followUpsDone + 1;
    newFollowUpDue =
      newFollowUpsDone < channel.followupMax
        ? addDaysIST(today, channel.followupGapDays || 4)
        : null;
    newStatus = "applied";
  } else if (action === "got_reply") {
    logAction = "replied";
    newStatus = "replied";
    newFollowUpDue = null;
  } else if (action === "drop") {
    logAction = "dropped";
    newStatus = "dropped";
    newFollowUpDue = null;
  }

  // 1. Insert into followup_log with prev state
  const [log] = await db
    .insert(followupLog)
    .values({
      entryId,
      action: logAction,
      prevFollowUpDue: entry.followUpDue,
      prevStatus: entry.status,
      prevFollowUpsDone: entry.followUpsDone,
      doneOn: today,
    })
    .returning();

  // 2. Update entry
  await db
    .update(entries)
    .set({
      status: newStatus as typeof entry.status,
      followUpDue: newFollowUpDue,
      followUpsDone: newFollowUpsDone,
      statusUpdatedAt: new Date(),
    })
    .where(eq(entries.id, entryId));

  revalidatePath("/");
  revalidatePath("/followups");
  return { success: true, logId: log.id, newFollowUpDue };
}

/**
 * Undoes an action recorded in followup_log:
 * Restores previous status, follow_up_due, and follow_ups_done, and deletes the log row.
 */
export async function undoFollowupAction(logId: number) {
  await requireAuth();

  const [log] = await db
    .select()
    .from(followupLog)
    .where(eq(followupLog.id, logId))
    .limit(1);

  if (!log) {
    throw new Error("Log entry not found");
  }

  // Restore entry
  await db
    .update(entries)
    .set({
      status: (log.prevStatus || "applied") as any,
      followUpDue: log.prevFollowUpDue,
      followUpsDone: log.prevFollowUpsDone ?? 0,
      statusUpdatedAt: new Date(),
    })
    .where(eq(entries.id, log.entryId));

  // Delete the log row
  await db.delete(followupLog).where(eq(followupLog.id, logId));

  revalidatePath("/");
  revalidatePath("/followups");
  return { success: true };
}

/**
 * Reschedules a follow-up to a new IST date
 */
export async function rescheduleFollowup({
  entryId,
  newDueDate,
}: {
  entryId: string;
  newDueDate: string;
}) {
  await requireAuth();

  await db
    .update(entries)
    .set({
      followUpDue: newDueDate,
    })
    .where(eq(entries.id, entryId));

  revalidatePath("/");
  revalidatePath("/followups");
  return { success: true };
}

/**
 * DEV TEST HELPER:
 * Moves an entry's follow-up due date to today so you don't have to wait 3 days to test follow-ups!
 */
export async function fastForwardFollowupToToday(entryId?: string) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This test helper is disabled in production.");
  }
  await requireAuth();

  const today = todayIST();

  let targetId = entryId;
  if (!targetId) {
    const [candidate] = await db
      .select({ id: entries.id })
      .from(entries)
      .where(eq(entries.status, "applied"))
      .orderBy(desc(entries.createdAt))
      .limit(1);

    if (!candidate) {
      throw new Error("No active applied entries found to simulate.");
    }
    targetId = candidate.id;
  }

  await db
    .update(entries)
    .set({
      followUpDue: today,
    })
    .where(eq(entries.id, targetId));

  revalidatePath("/");
  revalidatePath("/followups");
  return { success: true, entryId: targetId };
}
