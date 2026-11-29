import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { entries, channels, followupLog } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { todayIST } from "@/lib/date";
import { toCsv } from "@/lib/csv";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * GET /api/export?type=entries   -> every entry
 * GET /api/export?type=followups -> every follow-up action
 * Requires a valid session (also enforced by middleware).
 */
export async function GET(req: NextRequest) {
  if (!(await getSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const type = req.nextUrl.searchParams.get("type") === "followups" ? "followups" : "entries";
  const today = todayIST();
  let csv: string;

  if (type === "entries") {
    const rows = await db
      .select({
        id: entries.id,
        appliedOn: entries.appliedOn,
        channel: channels.name,
        card: channels.card,
        company: entries.company,
        role: entries.role,
        contact: entries.contact,
        jobUrl: entries.jobUrl,
        resume: entries.resume,
        foundVia: entries.foundVia,
        status: entries.status,
        followUpDue: entries.followUpDue,
        followUpsDone: entries.followUpsDone,
        notes: entries.notes,
        jdText: entries.jdText,
        createdAt: entries.createdAt,
      })
      .from(entries)
      .innerJoin(channels, eq(entries.channelId, channels.id))
      .orderBy(asc(entries.appliedOn), asc(entries.createdAt));

    csv = toCsv(
      [
        "id", "applied_on", "channel", "card", "company", "role", "contact", "job_url",
        "resume", "found_via", "status", "follow_up_due", "follow_ups_done", "notes",
        "job_description", "created_at",
      ],
      rows.map((r) => [
        r.id, r.appliedOn, r.channel, r.card, r.company, r.role, r.contact, r.jobUrl,
        r.resume, r.foundVia, r.status, r.followUpDue, r.followUpsDone, r.notes,
        r.jdText, r.createdAt,
      ])
    );
  } else {
    const rows = await db
      .select({
        id: followupLog.id,
        entryId: followupLog.entryId,
        company: entries.company,
        channel: channels.name,
        action: followupLog.action,
        doneOn: followupLog.doneOn,
        createdAt: followupLog.createdAt,
      })
      .from(followupLog)
      .innerJoin(entries, eq(followupLog.entryId, entries.id))
      .innerJoin(channels, eq(entries.channelId, channels.id))
      .orderBy(asc(followupLog.doneOn), asc(followupLog.id));

    csv = toCsv(
      ["id", "entry_id", "company", "channel", "action", "done_on", "created_at"],
      rows.map((r) => [r.id, r.entryId, r.company, r.channel, r.action, r.doneOn, r.createdAt])
    );
  }

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="job-tracker-${type}-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
