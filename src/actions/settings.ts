"use server";

import { db } from "@/db";
import {
  channels,
  checklistItems,
  savedSearches,
  settings,
  type Channel,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { SAVED_SEARCH_KINDS, type SavedSearchKind } from "@/lib/constants";
import { and, asc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export interface GeneralSettings {
  dailyTarget: number;
  resumes: string[];
  foundViaOptions: string[];
  duplicateLookbackDays: number;
}

export interface SettingsChecklistItem {
  id: number;
  name: string;
  note: string | null;
  sort: number;
  active: boolean;
  searches: {
    id: number;
    label: string;
    kind: SavedSearchKind;
    text: string;
  }[];
}

export interface SettingsPageData {
  general: GeneralSettings;
  channels: Channel[];
  checklist: SettingsChecklistItem[];
}

const DEFAULT_RESUMES = ["Java resume", "MERN resume", "Python resume"];
const DEFAULT_FOUND_VIA = [
  "Telegram",
  "WhatsApp",
  "LinkedIn search",
  "Google search",
  "Reddit",
  "Job board alert",
  "Direct",
];

function revalidateAll() {
  for (const path of ["/", "/settings", "/applications", "/followups", "/insights", "/calendar"]) {
    revalidatePath(path);
  }
}

function cleanList(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const value = raw.trim();
    const key = value.toLowerCase();
    if (value && !seen.has(key)) {
      seen.add(key);
      out.push(value);
    }
  }
  return out;
}

export async function getSettingsData(): Promise<SettingsPageData> {
  await requireAuth();

  const settingRows = await db.select().from(settings);
  const map = new Map(settingRows.map((s) => [s.key, s.value]));

  const general: GeneralSettings = {
    dailyTarget: typeof map.get("daily_target") === "number" ? (map.get("daily_target") as number) : 25,
    resumes: Array.isArray(map.get("resumes")) ? (map.get("resumes") as string[]) : DEFAULT_RESUMES,
    foundViaOptions: Array.isArray(map.get("found_via_options"))
      ? (map.get("found_via_options") as string[])
      : DEFAULT_FOUND_VIA,
    duplicateLookbackDays:
      typeof map.get("duplicate_lookback_days") === "number"
        ? (map.get("duplicate_lookback_days") as number)
        : 90,
  };

  const channelRows = await db
    .select()
    .from(channels)
    .orderBy(asc(channels.sort), asc(channels.id));

  const items = await db
    .select()
    .from(checklistItems)
    .orderBy(asc(checklistItems.sort), asc(checklistItems.id));
  const searches = await db
    .select()
    .from(savedSearches)
    .orderBy(asc(savedSearches.sort), asc(savedSearches.id));

  return {
    general,
    channels: channelRows,
    checklist: items.map((item) => ({
      id: item.id,
      name: item.name,
      note: item.note,
      sort: item.sort,
      active: item.active,
      searches: searches
        .filter((s) => s.checklistItemId === item.id)
        .map((s) => ({ id: s.id, label: s.label, kind: s.kind, text: s.text })),
    })),
  };
}

/* ----------------------------- General settings ---------------------------- */

const generalSchema = z.object({
  dailyTarget: z.number().int().min(1).max(500),
  resumes: z.array(z.string().max(80)).max(30),
  foundViaOptions: z.array(z.string().max(60)).max(30),
  duplicateLookbackDays: z.number().int().min(1).max(730),
});

async function upsertSetting(key: string, value: unknown) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function saveGeneralSettings(input: GeneralSettings) {
  await requireAuth();
  const parsed = generalSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Check the values: target 1 to 500, look-back 1 to 730 days, names under 80 characters.");
  }
  const data = parsed.data;
  const resumes = cleanList(data.resumes);
  if (resumes.length === 0) throw new Error("Keep at least one resume name.");

  await upsertSetting("daily_target", data.dailyTarget);
  await upsertSetting("resumes", resumes);
  await upsertSetting("found_via_options", cleanList(data.foundViaOptions));
  await upsertSetting("duplicate_lookback_days", data.duplicateLookbackDays);

  revalidateAll();
  return { success: true };
}

/* --------------------------------- Channels -------------------------------- */

const channelUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  active: z.boolean(),
  hasFollowup: z.boolean(),
  followupFirstDays: z.number().int().min(1).max(60),
  followupGapDays: z.number().int().min(1).max(60),
  followupMax: z.number().int().min(1).max(10),
  showFoundVia: z.boolean(),
  countsAsApplication: z.boolean(),
});

export type ChannelUpdate = z.input<typeof channelUpdateSchema>;

export async function updateChannel(id: number, update: ChannelUpdate) {
  await requireAuth();
  const parsed = channelUpdateSchema.safeParse(update);
  if (!parsed.success) throw new Error("Check the channel values: names up to 60 characters, follow-up days 1 to 60, rounds 1 to 10.");

  const [existing] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!existing) throw new Error("Channel not found");

  await db.update(channels).set(parsed.data).where(eq(channels.id, id));
  revalidateAll();
  return { success: true };
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

export async function createJobBoard(rawName: string) {
  await requireAuth();
  const parsed = z.string().trim().min(1).max(60).safeParse(rawName);
  if (!parsed.success) throw new Error("Enter a board name up to 60 characters.");
  const name = parsed.data;

  const boards = await db
    .select({ id: channels.id, name: channels.name, sort: channels.sort })
    .from(channels)
    .where(eq(channels.card, "Job boards"));
  if (boards.some((b) => b.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`"${name}" is already in your job boards.`);
  }

  const baseKey = slugify(name) || "board";
  let key = baseKey;
  for (let n = 2; n < 100; n++) {
    const [clash] = await db.select({ id: channels.id }).from(channels).where(eq(channels.key, key)).limit(1);
    if (!clash) break;
    key = `${baseKey}_${n}`;
  }

  const [{ maxSort }] = await db
    .select({ maxSort: sql<number>`coalesce(max(${channels.sort}), 0)::int` })
    .from(channels);

  await db.insert(channels).values({
    card: "Job boards",
    name,
    key,
    mode: "tap",
    countsAsApplication: true,
    showFoundVia: false,
    sort: Number(maxSort) + 1,
    active: true,
  });

  revalidateAll();
  return { success: true };
}

/** Swaps a channel with its neighbour inside the same card. */
export async function moveChannel(id: number, direction: "up" | "down") {
  await requireAuth();
  const [channel] = await db.select().from(channels).where(eq(channels.id, id)).limit(1);
  if (!channel) throw new Error("Channel not found");

  const siblings = await db
    .select({ id: channels.id, sort: channels.sort })
    .from(channels)
    .where(eq(channels.card, channel.card))
    .orderBy(asc(channels.sort), asc(channels.id));

  await swapSort(siblings, id, direction, async (rowId, sort) => {
    await db.update(channels).set({ sort }).where(eq(channels.id, rowId));
  });
  revalidateAll();
  return { success: true };
}

async function swapSort(
  rows: { id: number; sort: number }[],
  id: number,
  direction: "up" | "down",
  write: (id: number, sort: number) => Promise<void>
) {
  const index = rows.findIndex((r) => r.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= rows.length) return;

  const reordered = [...rows];
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];

  // Reuse the existing sort values in order; if they contain ties, number afresh.
  let values = rows.map((r) => r.sort);
  const strictlyIncreasing = values.every((v, i) => i === 0 || v > values[i - 1]);
  if (!strictlyIncreasing) {
    const base = Math.min(...values);
    values = rows.map((_, i) => base + i);
  }
  for (let i = 0; i < reordered.length; i++) {
    if (reordered[i].sort !== values[i] || reordered[i].id !== rows[i].id) {
      await write(reordered[i].id, values[i]);
    }
  }
}

/* ------------------------------ Checklist items ----------------------------- */

const checklistSchema = z.object({
  name: z.string().trim().min(1).max(120),
  note: z.string().trim().max(300).optional(),
});

export async function createChecklistItem(input: { name: string; note?: string }) {
  await requireAuth();
  const parsed = checklistSchema.safeParse(input);
  if (!parsed.success) throw new Error("Enter a routine name up to 120 characters.");

  const [{ maxSort }] = await db
    .select({ maxSort: sql<number>`coalesce(max(${checklistItems.sort}), 0)::int` })
    .from(checklistItems);

  await db.insert(checklistItems).values({
    name: parsed.data.name,
    note: parsed.data.note || null,
    sort: Number(maxSort) + 1,
    active: true,
  });
  revalidateAll();
  return { success: true };
}

export async function updateChecklistItem(
  id: number,
  input: { name: string; note?: string; active: boolean }
) {
  await requireAuth();
  const parsed = checklistSchema.extend({ active: z.boolean() }).safeParse(input);
  if (!parsed.success) throw new Error("Enter a routine name up to 120 characters.");

  await db
    .update(checklistItems)
    .set({ name: parsed.data.name, note: parsed.data.note || null, active: parsed.data.active })
    .where(eq(checklistItems.id, id));
  revalidateAll();
  return { success: true };
}

export async function moveChecklistItem(id: number, direction: "up" | "down") {
  await requireAuth();
  const rows = await db
    .select({ id: checklistItems.id, sort: checklistItems.sort })
    .from(checklistItems)
    .orderBy(asc(checklistItems.sort), asc(checklistItems.id));

  await swapSort(rows, id, direction, async (rowId, sort) => {
    await db.update(checklistItems).set({ sort }).where(eq(checklistItems.id, rowId));
  });
  revalidateAll();
  return { success: true };
}

export async function deleteChecklistItem(id: number) {
  await requireAuth();
  // Remove the item's saved searches first so none are left orphaned.
  await db.delete(savedSearches).where(eq(savedSearches.checklistItemId, id));
  await db.delete(checklistItems).where(eq(checklistItems.id, id));
  revalidateAll();
  return { success: true };
}

/* ------------------------------- Saved searches ----------------------------- */

const searchSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    kind: z.enum(SAVED_SEARCH_KINDS),
    text: z.string().trim().min(1).max(1000),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "url" && !/^https?:\/\//i.test(value.text)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["text"],
        message: "A link must start with http:// or https://",
      });
    }
  });

export async function createSavedSearch(
  checklistItemId: number,
  input: { label: string; kind: SavedSearchKind; text: string }
) {
  await requireAuth();
  const parsed = searchSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Check the label and search text.");
  }

  const [item] = await db
    .select({ id: checklistItems.id })
    .from(checklistItems)
    .where(eq(checklistItems.id, checklistItemId))
    .limit(1);
  if (!item) throw new Error("Routine not found");

  const [{ maxSort }] = await db
    .select({ maxSort: sql<number>`coalesce(max(${savedSearches.sort}), 0)::int` })
    .from(savedSearches)
    .where(eq(savedSearches.checklistItemId, checklistItemId));

  await db.insert(savedSearches).values({
    checklistItemId,
    label: parsed.data.label,
    kind: parsed.data.kind,
    text: parsed.data.kind === "linkedin_hashtag" ? parsed.data.text.replace(/^#/, "") : parsed.data.text,
    sort: Number(maxSort) + 1,
  });
  revalidateAll();
  return { success: true };
}

export async function updateSavedSearch(
  id: number,
  input: { label: string; kind: SavedSearchKind; text: string }
) {
  await requireAuth();
  const parsed = searchSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Check the label and search text.");
  }
  await db
    .update(savedSearches)
    .set({
      label: parsed.data.label,
      kind: parsed.data.kind,
      text: parsed.data.kind === "linkedin_hashtag" ? parsed.data.text.replace(/^#/, "") : parsed.data.text,
    })
    .where(eq(savedSearches.id, id));
  revalidateAll();
  return { success: true };
}

export async function deleteSavedSearch(id: number) {
  await requireAuth();
  await db.delete(savedSearches).where(and(eq(savedSearches.id, id)));
  revalidateAll();
  return { success: true };
}
