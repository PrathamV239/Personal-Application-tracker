"use server";

import { db } from "@/db";
import { entries, channels } from "@/db/schema";
import { todayIST } from "@/lib/date";
import { eq, and, sql, lte } from "drizzle-orm";
import { getSession } from "@/lib/auth";

export async function getOpenFollowupCount(): Promise<number> {
  try {
    if (!(await getSession())) return 0;
    const today = todayIST();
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

    return Number(openDue?.count || 0);
  } catch {
    return 0;
  }
}

