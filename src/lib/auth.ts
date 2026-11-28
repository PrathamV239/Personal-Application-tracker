import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE_NAME = "session";
const EXPIRATION_TIME = "30d"; // 30 days
const MAX_AGE = 30 * 24 * 60 * 60; // 30 days in seconds

function getSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    // Fail closed in production: never sign sessions with a guessable key.
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set to at least 32 characters in production");
    }
    return new TextEncoder().encode(secret || "dev-only-secret-never-used-in-production-0000");
  }
  return new TextEncoder().encode(secret);
}

/**
 * Timing-safe password verification using SHA-256 hashes
 */
export function verifyPassword(submitted: string, expected: string): boolean {
  if (!submitted || !expected) return false;
  const submittedHash = crypto.createHash("sha256").update(submitted).digest();
  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(submittedHash, expectedHash);
}

/**
 * Creates a signed JWT session token with 30-day validity
 */
export async function createSessionToken(): Promise<string> {
  return await new SignJWT({ authenticated: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(EXPIRATION_TIME)
    .sign(getSecretKey());
}

/**
 * Verifies a JWT session token
 */
export async function verifySessionToken(token: string): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload.authenticated === true;
  } catch {
    return false;
  }
}

/**
 * Sets session cookie on Next.js response headers or cookies()
 */
export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

/**
 * Clears the session cookie
 */
export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

/**
 * Validates session for server actions or server components
 */
export async function getSession(): Promise<boolean> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(COOKIE_NAME);
  if (!sessionCookie?.value) return false;
  return await verifySessionToken(sessionCookie.value);
}

/**
 * Assertion helper to protect Server Actions
 */
export async function requireAuth() {
  const isAuth = await getSession();
  if (!isAuth) {
    throw new Error("Unauthorized: Invalid or missing session");
  }
}

