"use server";

import { db } from "@/db";
import { entries, channels, settings } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { todayIST, addDaysIST } from "@/lib/date";
import { calculateInitialFollowupDue } from "@/lib/business-logic";
import { eq, and, sql, desc, gte, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function createTapEntry({
  channelId,
  resume,
  foundVia,
}: {
  channelId: number;
  resume?: string;
  foundVia?: string;
}) {
  await requireAuth();

  const today = todayIST();

  const [channel] = await db
    .select()
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1);

  if (!channel) {
    throw new Error("Channel not found");
  }

  const followUpDue = channel.hasFollowup
    ? calculateInitialFollowupDue(today, true, channel.followupFirstDays)
    : null;

  const [inserted] = await db
    .insert(entries)
    .values({
      channelId,
      appliedOn: today,
      resume: resume || null,
      foundVia: channel.showFoundVia ? foundVia || null : null,
      status: "applied",
      followUpDue,
      followUpsDone: 0,
    })
    .returning();

  revalidatePath("/");
  return inserted;
}

export async function createDetailedEntry({
  channelId,
  company,
  role,
  contact,
  jobUrl,
  jdText,
  resume,
  foundVia,
  notes,
  remindFollowup,
}: {
  channelId: number;
  company?: string;
  role?: string;
  contact?: string;
  jobUrl?: string;
  jdText?: string;
  resume?: string;
  foundVia?: string;
  notes?: string;
  remindFollowup?: boolean;
}) {
  await requireAuth();

  const [channel] = await db
    .select()
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1);

  if (!channel) {
    throw new Error("Channel not found");
  }

  const trimmedCompany = company?.trim() || null;
  if (channel.needsCompany && !trimmedCompany) {
    throw new Error("Company name is required for this channel");
  }

  const today = todayIST();

  // Follow-up scheduling: on if channel has follow-up configured OR if user checked "Remind me to follow up"
  const shouldFollowup = channel.hasFollowup || Boolean(remindFollowup);
  const followUpDue = shouldFollowup
    ? calculateInitialFollowupDue(today, true, channel.followupFirstDays || 3)
    : null;

  const [inserted] = await db
    .insert(entries)
    .values({
      channelId,
      appliedOn: today,
      company: trimmedCompany,
      role: role?.trim() || null,
      contact: contact?.trim() || null,
      jobUrl: jobUrl?.trim() || null,
      jdText: jdText?.trim() || null,
      resume: resume?.trim() || null,
      foundVia: channel.showFoundVia ? foundVia?.trim() || null : null,
      notes: notes?.trim() || null,
      status: "applied",
      followUpDue,
      followUpsDone: 0,
    })
    .returning();

  revalidatePath("/");
  return inserted;
}

/**
 * Batch logs multiple applications for a job board from text area lines.
 * Each line is "Company - Role". Empty box logs 1 blank entry.
 */
export async function createBatchJobBoardEntries({
  channelId,
  items,
  resume,
}: {
  channelId: number;
  items: { company: string | null; role: string | null }[];
  resume?: string;
}) {
  await requireAuth();

  const [channel] = await db
    .select()
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1);

  if (!channel) {
    throw new Error("Channel not found");
  }

  const today = todayIST();

  // If no items provided, log one blank entry
  const rowsToInsert =
    items.length > 0
      ? items.map((item) => ({
        channelId,
        appliedOn: today,
        company: item.company || null,
        role: item.role || null,
        resume: resume?.trim() || null,
        foundVia: null, // Job boards do not store found_via
        status: "applied" as const,
        followUpDue: null,
        followUpsDone: 0,
      }))
      : [
        {
          channelId,
          appliedOn: today,
          company: null,
          role: null,
          resume: resume?.trim() || null,
          foundVia: null,
          status: "applied" as const,
          followUpDue: null,
          followUpsDone: 0,
        },
      ];

  const inserted = await db.insert(entries).values(rowsToInsert).returning();

  revalidatePath("/");
  return {
    insertedIds: inserted.map((e) => e.id),
    count: inserted.length,
    channelName: channel.name,
  };
}

export async function deleteEntry(entryId: string) {
  await requireAuth();

  await db.delete(entries).where(eq(entries.id, entryId));
  revalidatePath("/");
  return { success: true };
}

export async function deleteEntries(entryIds: string[]) {
  await requireAuth();

  if (!entryIds || entryIds.length === 0) return { success: true };

  await db.delete(entries).where(inArray(entries.id, entryIds));
  revalidatePath("/");
  return { success: true };
}

export async function checkDuplicateCompany(company: string) {
  await requireAuth();

  const trimmed = company.trim().toLowerCase();
  if (!trimmed || trimmed.length < 2) {
    return [];
  }

  const today = todayIST();

  // Get duplicate lookback days from settings
  const [setting] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "duplicate_lookback_days"))
    .limit(1);

  const lookbackDays = typeof setting?.value === "number" ? setting.value : 90;
  const cutoffDate = addDaysIST(today, -lookbackDays);

  const matches = await db
    .select({
      id: entries.id,
      company: entries.company,
      role: entries.role,
      appliedOn: entries.appliedOn,
      status: entries.status,
      channelName: channels.name,
      channelCard: channels.card,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id))
    .where(
      and(
        sql`lower(${entries.company}) = ${trimmed}`,
        gte(entries.appliedOn, cutoffDate)
      )
    )
    .orderBy(desc(entries.appliedOn))
    .limit(5);

  return matches;
}
