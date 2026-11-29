"use server";

import { db } from "@/db";
import { entries, channels, followupLog } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { todayIST } from "@/lib/date";
import { ENTRY_STATUSES, NO_RESUME_FILTER, type EntryStatus } from "@/lib/constants";
import { escapeLike } from "@/lib/sql-utils";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const PAGE_SIZE = 50;
const GROUP_LIMIT = 500;

export interface ApplicationFilters {
  channelId?: number;
  status?: EntryStatus;
  resume?: string;
  foundVia?: string;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  grouped?: boolean;
}

export interface ApplicationRow {
  id: string;
  appliedOn: string;
  channelId: number;
  channelName: string;
  channelCard: string;
  company: string | null;
  role: string | null;
  contact: string | null;
  jobUrl: string | null;
  hasJd: boolean;
  resume: string | null;
  foundVia: string | null;
  notes: string | null;
  status: EntryStatus;
  followUpDue: string | null;
  followUpsDone: number;
}

export interface ApplicationsPageData {
  rows: ApplicationRow[];
  total: number;
  page: number;
  pageSize: number;
  /** True when the grouped view hit its row cap and is not showing everything. */
  truncated: boolean;
  grouped: boolean;
  today: string;
  channelOptions: { id: number; name: string; card: string; active: boolean }[];
  resumeOptions: string[];
  foundViaOptions: string[];
}

export interface ApplicationDetail extends ApplicationRow {
  jdText: string | null;
  createdAt: Date;
  followupHistory: {
    id: number;
    action: "followed_up" | "replied" | "dropped";
    doneOn: string;
  }[];
}

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const filtersSchema = z.object({
  channelId: z.number().int().positive().optional(),
  status: z.enum(ENTRY_STATUSES).optional(),
  resume: z.string().max(200).optional(),
  foundVia: z.string().max(200).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  q: z.string().max(200).optional(),
  page: z.number().int().min(1).max(10000).optional(),
  grouped: z.boolean().optional(),
});

function buildWhere(f: z.infer<typeof filtersSchema>): SQL | undefined {
  const conds: (SQL | undefined)[] = [];
  if (f.channelId) conds.push(eq(entries.channelId, f.channelId));
  if (f.status) conds.push(eq(entries.status, f.status));
  if (f.resume) {
    conds.push(
      f.resume === NO_RESUME_FILTER
        ? isNull(entries.resume)
        : eq(entries.resume, f.resume)
    );
  }
  if (f.foundVia) conds.push(eq(entries.foundVia, f.foundVia));
  if (f.from) conds.push(gte(entries.appliedOn, f.from));
  if (f.to) conds.push(lte(entries.appliedOn, f.to));
  const q = f.q?.trim();
  if (q) {
    const like = `%${escapeLike(q)}%`;
    conds.push(
      or(
        ilike(entries.company, like),
        ilike(entries.role, like),
        ilike(entries.contact, like),
        ilike(entries.notes, like)
      )
    );
  }
  return and(...conds);
}

function selectRows() {
  return db
    .select({
      id: entries.id,
      appliedOn: entries.appliedOn,
      channelId: entries.channelId,
      channelName: channels.name,
      channelCard: channels.card,
      company: entries.company,
      role: entries.role,
      contact: entries.contact,
      jobUrl: entries.jobUrl,
      hasJd: sql<boolean>`coalesce(length(${entries.jdText}), 0) > 0`,
      resume: entries.resume,
      foundVia: entries.foundVia,
      notes: entries.notes,
      status: entries.status,
      followUpDue: entries.followUpDue,
      followUpsDone: entries.followUpsDone,
    })
    .from(entries)
    .innerJoin(channels, eq(entries.channelId, channels.id));
}

export async function getApplicationsPage(
  rawFilters: ApplicationFilters = {}
): Promise<ApplicationsPageData> {
  await requireAuth();

  const parsed = filtersSchema.safeParse(rawFilters);
  const filters = parsed.success ? parsed.data : {};
  const where = buildWhere(filters);
  const grouped = filters.grouped === true;
  const page = filters.page ?? 1;

  const [{ count: totalRaw }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(entries)
    .where(where);
  const total = Number(totalRaw || 0);

  const rows = grouped
    ? await selectRows()
        .where(where)
        .orderBy(
          sql`lower(${entries.company}) asc nulls last`,
          desc(entries.appliedOn),
          desc(entries.createdAt)
        )
        .limit(GROUP_LIMIT)
    : await selectRows()
        .where(where)
        .orderBy(desc(entries.appliedOn), desc(entries.createdAt))
        .limit(PAGE_SIZE)
        .offset((page - 1) * PAGE_SIZE);

  const channelOptions = await db
    .select({
      id: channels.id,
      name: channels.name,
      card: channels.card,
      active: channels.active,
    })
    .from(channels)
    .orderBy(asc(channels.sort), asc(channels.id));

  const resumeRows = await db
    .selectDistinct({ resume: entries.resume })
    .from(entries)
    .where(isNotNull(entries.resume))
    .orderBy(asc(entries.resume));
  const foundViaRows = await db
    .selectDistinct({ foundVia: entries.foundVia })
    .from(entries)
    .where(isNotNull(entries.foundVia))
    .orderBy(asc(entries.foundVia));

  return {
    rows,
    total,
    page,
    pageSize: PAGE_SIZE,
    truncated: grouped && total > GROUP_LIMIT,
    grouped,
    today: todayIST(),
    channelOptions,
    resumeOptions: resumeRows.map((r) => r.resume as string),
    foundViaOptions: foundViaRows.map((r) => r.foundVia as string),
  };
}

async function loadDetail(id: string): Promise<ApplicationDetail | null> {
  const [row] = await selectRows().where(eq(entries.id, id)).limit(1);
  if (!row) return null;

  const [extra] = await db
    .select({ jdText: entries.jdText, createdAt: entries.createdAt })
    .from(entries)
    .where(eq(entries.id, id))
    .limit(1);

  const history = await db
    .select({
      id: followupLog.id,
      action: followupLog.action,
      doneOn: followupLog.doneOn,
    })
    .from(followupLog)
    .where(eq(followupLog.entryId, id))
    .orderBy(asc(followupLog.doneOn), asc(followupLog.id));

  return {
    ...row,
    jdText: extra?.jdText ?? null,
    createdAt: extra?.createdAt ?? new Date(),
    followupHistory: history,
  };
}

export async function getApplicationDetail(
  id: string
): Promise<ApplicationDetail | null> {
  await requireAuth();
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) return null;
  return loadDetail(parsed.data);
}

const updateSchema = z.object({
  company: z.string().max(200).optional(),
  role: z.string().max(200).optional(),
  contact: z.string().max(3000).optional(),
  jobUrl: z.string().max(2000).optional(),
  jdText: z.string().max(60000).optional(),
  resume: z.string().max(200).optional(),
  foundVia: z.string().max(200).optional(),
  notes: z.string().max(5000).optional(),
  status: z.enum(ENTRY_STATUSES).optional(),
  appliedOn: dateString.optional(),
  followUpDue: dateString.nullable().optional(),
});

export type ApplicationUpdate = z.input<typeof updateSchema>;

function blankToNull(value: string | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function revalidateAll() {
  for (const path of ["/", "/applications", "/followups", "/calendar", "/insights"]) {
    revalidatePath(path);
  }
}

export async function updateApplication(
  id: string,
  update: ApplicationUpdate
): Promise<ApplicationDetail> {
  await requireAuth();

  const idParsed = z.string().uuid().safeParse(id);
  if (!idParsed.success) throw new Error("Invalid entry id");
  const parsed = updateSchema.safeParse(update);
  if (!parsed.success) throw new Error("Some fields are invalid. Check the dates and lengths.");
  const data = parsed.data;

  const [current] = await db
    .select({ status: entries.status })
    .from(entries)
    .where(eq(entries.id, idParsed.data))
    .limit(1);
  if (!current) throw new Error("Entry not found");

  const finalStatus = data.status ?? current.status;

  const set: Partial<typeof entries.$inferInsert> = {};
  const assign = <K extends keyof typeof entries.$inferInsert>(
    key: K,
    value: (typeof entries.$inferInsert)[K] | undefined
  ) => {
    if (value !== undefined) set[key] = value;
  };

  assign("company", blankToNull(data.company));
  assign("role", blankToNull(data.role));
  assign("contact", blankToNull(data.contact));
  assign("jobUrl", blankToNull(data.jobUrl));
  assign("jdText", blankToNull(data.jdText));
  assign("resume", blankToNull(data.resume));
  assign("foundVia", blankToNull(data.foundVia));
  assign("notes", blankToNull(data.notes));
  assign("appliedOn", data.appliedOn);

  if (data.status !== undefined && data.status !== current.status) {
    set.status = data.status;
    set.statusUpdatedAt = new Date();
  }

  // A reminder only makes sense while the entry is still waiting for a reply.
  if (finalStatus !== "applied") {
    set.followUpDue = null;
  } else if (data.followUpDue !== undefined) {
    set.followUpDue = data.followUpDue;
  }

  if (Object.keys(set).length > 0) {
    await db.update(entries).set(set).where(eq(entries.id, idParsed.data));
  }

  revalidateAll();
  const detail = await loadDetail(idParsed.data);
  if (!detail) throw new Error("Entry not found");
  return detail;
}

export async function deleteApplications(ids: string[]) {
  await requireAuth();
  const parsed = z.array(z.string().uuid()).max(1000).safeParse(ids);
  if (!parsed.success) throw new Error("Invalid selection");
  if (parsed.data.length === 0) return { success: true, deleted: 0 };

  await db.delete(entries).where(inArray(entries.id, parsed.data));
  revalidateAll();
  return { success: true, deleted: parsed.data.length };
}
