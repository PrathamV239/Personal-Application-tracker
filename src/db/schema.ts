import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  date,
  timestamp,
  uuid,
  jsonb,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

export const channels = pgTable("channels", {
  id: serial("id").primaryKey(),
  card: text("card").notNull(),
  name: text("name").notNull(),
  key: text("key").unique().notNull(),
  mode: text("mode", { enum: ["tap", "detailed"] }).notNull(),
  needsCompany: boolean("needs_company").notNull().default(false),
  needsRole: boolean("needs_role").notNull().default(false),
  showContact: boolean("show_contact").notNull().default(false),
  showJd: boolean("show_jd").notNull().default(false),
  showFoundVia: boolean("show_found_via").notNull().default(false),
  hasFollowup: boolean("has_followup").notNull().default(false),
  followupFirstDays: integer("followup_first_days").notNull().default(3),
  followupGapDays: integer("followup_gap_days").notNull().default(4),
  followupMax: integer("followup_max").notNull().default(2),
  countsAsApplication: boolean("counts_as_application").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const entries = pgTable(
  "entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    appliedOn: date("applied_on").notNull(), // IST date: YYYY-MM-DD
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    company: text("company"),
    role: text("role"),
    contact: text("contact"),
    jobUrl: text("job_url"),
    jdText: text("jd_text"),
    resume: text("resume"),
    foundVia: text("found_via"),
    notes: text("notes"),
    status: text("status", {
      enum: [
        "applied",
        "replied",
        "interview",
        "offer",
        "rejected",
        "ghosted",
        "dropped",
      ],
    })
      .notNull()
      .default("applied"),
    statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    followUpDue: date("follow_up_due"),
    followUpsDone: integer("follow_ups_done").notNull().default(0),
  },
  (table) => [
    index("entries_applied_on_idx").on(table.appliedOn),
    index("entries_channel_applied_on_idx").on(table.channelId, table.appliedOn),
    index("entries_follow_up_due_idx").on(table.followUpDue),
    index("entries_lower_company_idx").on(sql`lower(${table.company})`),
  ]
);

export const followupLog = pgTable("followup_log", {
  id: serial("id").primaryKey(),
  entryId: uuid("entry_id")
    .notNull()
    .references(() => entries.id, { onDelete: "cascade" }),
  action: text("action", {
    enum: ["followed_up", "replied", "dropped"],
  })
    .notNull()
    .default("followed_up"),
  prevFollowUpDue: date("prev_follow_up_due"),
  prevStatus: text("prev_status"),
  prevFollowUpsDone: integer("prev_follow_ups_done").default(0),
  doneOn: date("done_on").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const checklistItems = pgTable("checklist_items", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  note: text("note"),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const checklistLog = pgTable(
  "checklist_log",
  {
    itemId: integer("item_id")
      .notNull()
      .references(() => checklistItems.id, { onDelete: "cascade" }),
    doneOn: date("done_on").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.itemId, table.doneOn] }),
  ]
);

export const savedSearches = pgTable("saved_searches", {
  id: serial("id").primaryKey(),
  checklistItemId: integer("checklist_item_id").references(
    () => checklistItems.id,
    { onDelete: "set null" }
  ),
  label: text("label").notNull(),
  kind: text("kind", {
    enum: ["google", "linkedin_jobs", "linkedin_hashtag", "url"],
  }).notNull(),
  text: text("text").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

// Relations
export const channelRelations = relations(channels, ({ many }) => ({
  entries: many(entries),
}));

export const entryRelations = relations(entries, ({ one, many }) => ({
  channel: one(channels, {
    fields: [entries.channelId],
    references: [channels.id],
  }),
  followups: many(followupLog),
}));

export const followupLogRelations = relations(followupLog, ({ one }) => ({
  entry: one(entries, {
    fields: [followupLog.entryId],
    references: [entries.id],
  }),
}));

export const checklistItemRelations = relations(
  checklistItems,
  ({ many }) => ({
    logs: many(checklistLog),
    savedSearches: many(savedSearches),
  })
);

export const checklistLogRelations = relations(checklistLog, ({ one }) => ({
  item: one(checklistItems, {
    fields: [checklistLog.itemId],
    references: [checklistItems.id],
  }),
}));

export const savedSearchRelations = relations(savedSearches, ({ one }) => ({
  checklistItem: one(checklistItems, {
    fields: [savedSearches.checklistItemId],
    references: [checklistItems.id],
  }),
}));

export type Channel = typeof channels.$inferSelect;
export type NewChannel = typeof channels.$inferInsert;
export type Entry = typeof entries.$inferSelect;
export type NewEntry = typeof entries.$inferInsert;
export type FollowupLog = typeof followupLog.$inferSelect;
export type ChecklistItem = typeof checklistItems.$inferSelect;
export type ChecklistLog = typeof checklistLog.$inferSelect;
export type SavedSearch = typeof savedSearches.$inferSelect;
export type Setting = typeof settings.$inferSelect;
