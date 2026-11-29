import { STATUS_LABELS, type EntryStatus } from "@/lib/constants";
import { cn } from "@/lib/utils";

export const STATUS_STYLES: Record<EntryStatus, string> = {
  applied: "bg-secondary text-muted-foreground border-border",
  replied: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  interview: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  offer: "bg-green-500/15 text-green-400 border-green-500/30",
  rejected: "bg-red-500/15 text-red-400 border-red-500/30",
  ghosted: "bg-slate-500/15 text-slate-400 border-slate-500/30",
  dropped: "bg-amber-500/15 text-amber-500 border-amber-500/30",
};

export function StatusBadge({ status, className }: { status: EntryStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold",
        STATUS_STYLES[status],
        className
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Compact, locale-independent date like "28 Nov" (safe for server and client). */
export function shortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  }).format(date);
}
