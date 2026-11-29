/**
 * Escapes the special characters of a SQL LIKE / ILIKE pattern so that user
 * input is matched literally (Postgres uses backslash as the default escape).
 */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** True for a plain YYYY-MM-DD date string. */
export function isDateString(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}
