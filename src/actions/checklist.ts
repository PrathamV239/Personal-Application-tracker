"use server";

import { db } from "@/db";
import {
  checklistItems,
  checklistLog,
  savedSearches,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { todayIST, addDaysIST } from "@/lib/date";
import {
  calculateChecklistStreak,
  buildSavedSearchUrl,
} from "@/lib/business-logic";
import { eq, and, sql, asc, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export interface ChecklistItemWithData {
  id: number;
  name: string;
  note: string | null;
  sort: number;
  isDoneToday: boolean;
  streak: number;
  searches: {
    id: number;
    label: string;
    kind: "google" | "linkedin_jobs" | "linkedin_hashtag" | "url";
    text: string;
    url: string;
  }[];
}

export async function getChecklistData(): Promise<ChecklistItemWithData[]> {
  await requireAuth();

  const today = todayIST();
  const pastCutoff = addDaysIST(today, -60);

  // 1. Fetch active checklist items
  const items = await db
    .select()
    .from(checklistItems)
    .where(eq(checklistItems.active, true))
    .orderBy(asc(checklistItems.sort), asc(checklistItems.id));

  if (items.length === 0) return [];

  const itemIds = items.map((i) => i.id);

  // 2. Fetch saved searches
  const searches = await db
    .select()
    .from(savedSearches)
    .where(
      inArray(
        savedSearches.checklistItemId,
        itemIds.filter((id): id is number => typeof id === "number")
      )
    )
    .orderBy(asc(savedSearches.sort), asc(savedSearches.id));

  const searchesByItemId = new Map<number, typeof searches>();
  for (const s of searches) {
    if (s.checklistItemId) {
      const list = searchesByItemId.get(s.checklistItemId) || [];
      list.push(s);
      searchesByItemId.set(s.checklistItemId, list);
    }
  }

  // 3. Fetch checklist log history for streak calculations
  const logs = await db
    .select()
    .from(checklistLog)
    .where(
      and(
        inArray(checklistLog.itemId, itemIds),
        sql`${checklistLog.doneOn} >= ${pastCutoff}`
      )
    );

  const logsByItemId = new Map<number, Set<string>>();
  for (const l of logs) {
    const dates = logsByItemId.get(l.itemId) || new Set<string>();
    dates.add(l.doneOn);
    logsByItemId.set(l.itemId, dates);
  }

  // 4. Combine into rich items
  return items.map((item) => {
    const datesSet = logsByItemId.get(item.id) || new Set<string>();
    const isDoneToday = datesSet.has(today);
    const streak = calculateChecklistStreak(datesSet, today);

    const itemSearches = (searchesByItemId.get(item.id) || []).map((s) => ({
      id: s.id,
      label: s.label,
      kind: s.kind,
      text: s.text,
      url: buildSavedSearchUrl(s.kind, s.text),
    }));

  return {
      id: item.id,
      name: item.name,
      note: item.note,
      sort: item.sort,
      isDoneToday,
      streak,
      searches: itemSearches,
    };
  });
}

export async function toggleChecklistItem({
  itemId,
  done,
}: {
  itemId: number;
  done: boolean;
}) {
  await requireAuth();

  const today = todayIST();

  if (done) {
    // Check if already logged for today
    const [existing] = await db
      .select()
      .from(checklistLog)
      .where(
        and(
          eq(checklistLog.itemId, itemId),
          eq(checklistLog.doneOn, today)
        )
      )
      .limit(1);

    if (!existing) {
      await db.insert(checklistLog).values({
        itemId,
        doneOn: today,
      });
    }
  } else {
    // Delete log for today
    await db
      .delete(checklistLog)
      .where(
        and(
          eq(checklistLog.itemId, itemId),
          eq(checklistLog.doneOn, today)
        )
      );
  }

  revalidatePath("/");
  return { success: true };
}

