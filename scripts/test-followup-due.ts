import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../src/db/schema";
import { todayIST } from "../src/lib/date";
import { eq, desc } from "drizzle-orm";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("❌ DATABASE_URL is not set in .env.local");
    process.exit(1);
  }

  const sql = neon(url);
  const db = drizzle(sql, { schema });
  const today = todayIST();

  console.log(`🔍 Looking for an applied entry to fast-forward follow-up due date to today (${today})...`);

  // Find the most recent applied entry
  const [entry] = await db
    .select()
    .from(schema.entries)
    .where(eq(schema.entries.status, "applied"))
    .orderBy(desc(schema.entries.createdAt))
    .limit(1);

  if (!entry) {
    console.log("⚠️ No applied entries found. Logging a test cold email entry now...");

    const [channel] = await db
      .select()
      .from(schema.channels)
      .where(eq(schema.channels.key, "cold_email"))
      .limit(1);

    if (!channel) {
      console.error("❌ Channel 'cold_email' not found in database. Please run npm run db:seed first.");
      process.exit(1);
    }

    const [created] = await db
      .insert(schema.entries)
      .values({
        channelId: channel.id,
        appliedOn: today,
        company: "Acme Test Corp",
        role: "Full Stack Engineer",
        contact: "Alice Recruiter\nalice@acmetest.com\nlinkedin.com/in/alicetest",
        status: "applied",
        followUpDue: today, // set directly to today!
        followUpsDone: 0,
      })
      .returning();

    console.log(`✅ Created test entry for "${created.company}" with follow_up_due set to today (${today})!`);
    console.log("👉 Refresh your tracker at http://localhost:3000 to see it in 'Follow-ups Due Today'!");
    return;
  }

  // Update existing entry's follow-up due date to today
  await db
    .update(schema.entries)
    .set({
      followUpDue: today,
    })
    .where(eq(schema.entries.id, entry.id));

  console.log(`✅ Fast-forwarded follow-up due date to today (${today}) for entry:`);
  console.log(`   Company: "${entry.company || 'Unnamed'}"`);
  console.log(`   ID: ${entry.id}`);
  console.log("👉 Refresh your tracker at http://localhost:3000 to see it in 'Follow-ups Due Today'!");
}

main().catch((err) => {
  console.error("❌ Failed:", err);
  process.exit(1);
});

