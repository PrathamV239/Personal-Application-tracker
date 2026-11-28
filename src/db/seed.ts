import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { eq } from "drizzle-orm";

async function seed() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set");
    process.exit(1);
  }

  const sql = neon(url);
  const db = drizzle(sql, { schema });

  console.log("Seeding / updating channels...");
  const channelData: (typeof schema.channels.$inferInsert)[] = [
    {
      card: "Cold email",
      name: "Cold email",
      key: "cold_email",
      mode: "detailed",
      needsCompany: true,
      showContact: true,
      showJd: false,
      showFoundVia: true,
      hasFollowup: true,
      followupFirstDays: 3,
      followupGapDays: 4,
      followupMax: 2,
      countsAsApplication: true,
      sort: 1,
      active: true,
    },
    {
      card: "Cold DM",
      name: "Cold DM",
      key: "cold_dm",
      mode: "detailed",
      needsCompany: true,
      showContact: true,
      showJd: false,
      showFoundVia: true,
      hasFollowup: true,
      followupFirstDays: 3,
      followupGapDays: 4,
      followupMax: 2,
      countsAsApplication: true,
      sort: 2,
      active: true,
    },
    {
      card: "Easy apply",
      name: "Easy apply",
      key: "easy_apply",
      mode: "detailed", // Now has optional company, resume, extra notes
      needsCompany: false,
      showContact: false,
      showJd: false,
      showFoundVia: false,
      countsAsApplication: true,
      sort: 3,
      active: true,
    },
    {
      card: "LinkedIn",
      name: "LinkedIn apply",
      key: "linkedin_apply",
      mode: "detailed",
      needsCompany: true,
      needsRole: true,
      showContact: true,
      showJd: false,
      showFoundVia: false,
      hasFollowup: false, // Follow-up triggered via "Remind me to follow up" checkbox
      countsAsApplication: true,
      sort: 4,
      active: true,
    },
    {
      card: "LinkedIn",
      name: "LinkedIn referral ask",
      key: "linkedin_referral_ask",
      mode: "detailed",
      needsCompany: true,
      showContact: true,
      showJd: false,
      showFoundVia: false,
      hasFollowup: true,
      followupFirstDays: 3,
      followupGapDays: 4,
      followupMax: 2,
      countsAsApplication: false,
      sort: 5,
      active: false, // Spec: set active = false, do not delete rows
    },
    {
      card: "Career page",
      name: "Company career page",
      key: "career_page",
      mode: "detailed",
      needsCompany: true,
      needsRole: true,
      showContact: true,
      showJd: true,
      showFoundVia: true,
      hasFollowup: false, // Follow-up triggered via "Remind me to follow up" checkbox
      countsAsApplication: true,
      sort: 6,
      active: true,
    },
    // Job boards (all tap, showFoundVia: false)
    { card: "Job boards", name: "Instahyre", key: "instahyre", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 10, active: true },
    { card: "Job boards", name: "Naukri", key: "naukri", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 11, active: true },
    { card: "Job boards", name: "Unstop", key: "unstop", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 12, active: true },
    { card: "Job boards", name: "Indeed", key: "indeed", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 13, active: true },
    { card: "Job boards", name: "WorkIndia", key: "workindia", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 14, active: true },
    { card: "Job boards", name: "Foundit", key: "foundit", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 15, active: true },
    { card: "Job boards", name: "Shine", key: "shine", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 16, active: true },
    { card: "Job boards", name: "Placement India", key: "placement_india", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 17, active: true },
    { card: "Job boards", name: "Jobhai", key: "jobhai", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 18, active: true },
    // Newly added job boards
    { card: "Job boards", name: "Cutshort", key: "cutshort", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 19, active: true },
    { card: "Job boards", name: "Wellfound", key: "wellfound", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 20, active: true },
    { card: "Job boards", name: "Hirist", key: "hirist", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 21, active: true },
    { card: "Job boards", name: "Internshala", key: "internshala", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 22, active: true },
    { card: "Job boards", name: "Y Combinator", key: "y_combinator", mode: "tap", showFoundVia: false, countsAsApplication: true, sort: 23, active: true },
  ];

  for (const ch of channelData) {
    const existing = await db
      .select()
      .from(schema.channels)
      .where(eq(schema.channels.key, ch.key))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(schema.channels).values(ch);
      console.log(`+ Inserted channel: ${ch.name}`);
    } else {
      // Update flags idempotently
      await db
        .update(schema.channels)
        .set({
          card: ch.card,
          name: ch.name,
          mode: ch.mode,
          needsCompany: ch.needsCompany,
          needsRole: ch.needsRole,
          showContact: ch.showContact,
          showJd: ch.showJd,
          showFoundVia: ch.showFoundVia,
          hasFollowup: ch.hasFollowup,
          followupFirstDays: ch.followupFirstDays,
          followupGapDays: ch.followupGapDays,
          followupMax: ch.followupMax,
          countsAsApplication: ch.countsAsApplication,
          sort: ch.sort,
          active: ch.active,
        })
        .where(eq(schema.channels.key, ch.key));
      console.log(`~ Updated channel: ${ch.name} (active: ${ch.active}, showFoundVia: ${ch.showFoundVia})`);
    }
  }

  console.log("Seeding settings...");
  const defaultSettings = [
    { key: "daily_target", value: 25 },
    { key: "resumes", value: ["Java resume", "MERN resume", "Python resume"] },
    {
      key: "found_via_options",
      value: [
        "Telegram",
        "WhatsApp",
        "LinkedIn search",
        "Google search",
        "Reddit",
        "Job board alert",
        "Direct",
      ],
    },
    { key: "duplicate_lookback_days", value: 90 },
  ];

  for (const s of defaultSettings) {
    const existing = await db
      .select()
      .from(schema.settings)
      .where(eq(schema.settings.key, s.key))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(schema.settings).values(s);
    }
  }

  console.log("Seeding checklist items...");
  const checklistData = [
    { name: "Applied to all jobs from Telegram", sort: 1 },
    { name: "Applied to all jobs from WhatsApp", sort: 2 },
    { name: "LinkedIn search done (hashtags and boolean)", sort: 3 },
    { name: "Google boolean search done", sort: 4 },
    { name: "Reddit jobs checked", sort: 5 },
  ];

  for (const item of checklistData) {
    const existing = await db
      .select()
      .from(schema.checklistItems)
      .where(eq(schema.checklistItems.name, item.name))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(schema.checklistItems).values(item);
    }
  }

  console.log("Seeding saved searches...");
  const googleItem = await db
    .select()
    .from(schema.checklistItems)
    .where(eq(schema.checklistItems.name, "Google boolean search done"))
    .limit(1);

  if (googleItem.length > 0) {
    const existingSearch = await db
      .select()
      .from(schema.savedSearches)
      .where(eq(schema.savedSearches.label, "Lever SWE India"))
      .limit(1);

    if (existingSearch.length === 0) {
      await db.insert(schema.savedSearches).values({
        checklistItemId: googleItem[0].id,
        label: "Lever SWE India",
        kind: "google",
        text: 'site:jobs.lever.co "associate software engineer" (Bangalore OR India)',
        sort: 1,
      });
    }
  }

  console.log("✅ Seed & migration synchronization completed successfully!");
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
