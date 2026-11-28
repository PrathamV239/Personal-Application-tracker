import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const fallbackUrl = "postgresql://placeholder:placeholder@ep-placeholder.neon.tech/neondb?sslmode=require";
const connectionString = process.env.DATABASE_URL || fallbackUrl;

// Neon HTTP driver for Next.js App Router serverless / edge functions
const sql = neon(connectionString);

export const db = drizzle(sql, { schema });
