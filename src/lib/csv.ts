/**
 * Minimal CSV helpers for the data export.
 * Cells that start with a formula character are prefixed with an apostrophe so
 * spreadsheet apps do not execute them (CSV injection).
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text: string;
  if (value instanceof Date) {
    text = value.toISOString();
  } else {
    text = String(value);
  }
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(","));
  }
  // BOM so Excel opens UTF-8 correctly; CRLF line endings per RFC 4180.
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
