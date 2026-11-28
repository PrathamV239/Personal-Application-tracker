import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  APP_PASSWORD: z.string().min(1, "APP_PASSWORD is required"),
  SESSION_SECRET: z.string().min(16, "SESSION_SECRET must be at least 16 characters"),
  CRON_SECRET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  NOTIFY_EMAIL: z.string().optional(),
});

export const env = {
  get DATABASE_URL() {
    return process.env.DATABASE_URL || "";
  },
  get APP_PASSWORD() {
    return process.env.APP_PASSWORD || "";
  },
  get SESSION_SECRET() {
    return process.env.SESSION_SECRET || "";
  },
  get CRON_SECRET() {
    return process.env.CRON_SECRET;
  },
  get RESEND_API_KEY() {
    return process.env.RESEND_API_KEY;
  },
  get NOTIFY_EMAIL() {
    return process.env.NOTIFY_EMAIL;
  },
};

export function validateEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error("❌ Environment validation error:", result.error.format());
    throw new Error("Invalid environment variables");
  }
}

