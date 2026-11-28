"use client";

import { useState } from "react";
import { ChecklistItemWithData, toggleChecklistItem } from "@/actions/checklist";
import {
  Moon,
  Flame,
  Check,
  ExternalLink,
  Copy,
  CheckCheck,
  Search,
  Globe,
  Hash,
  Briefcase,
} from "lucide-react";

interface BeforeBedChecklistProps {
  initialItems: ChecklistItemWithData[];
}

export function BeforeBedChecklist({ initialItems }: BeforeBedChecklistProps) {
  const [items, setItems] = useState<ChecklistItemWithData[]>(initialItems);
  const [copiedSearchId, setCopiedSearchId] = useState<number | null>(null);

  async function handleToggle(itemId: number, currentlyDone: boolean) {
    const nextDone = !currentlyDone;

    // Optimistic update
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === itemId) {
          const streakAdjustment = nextDone ? (item.streak === 0 ? 1 : item.streak + 1) : Math.max(0, item.streak - 1);
          return {
            ...item,
            isDoneToday: nextDone,
            streak: streakAdjustment,
          };
        }
        return item;
      })
    );

    try {
      await toggleChecklistItem({ itemId, done: nextDone });
    } catch (err) {
      // Rollback
      setItems(initialItems);
      console.error("Toggle checklist item failed:", err);
    }
  }

  function handleCopy(searchId: number, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedSearchId(searchId);
    setTimeout(() => {
      setCopiedSearchId((prev) => (prev === searchId ? null : prev));
    }, 2000);
  }

  function getSearchKindIcon(kind: string) {
    switch (kind) {
      case "google":
        return <Search className="h-3.5 w-3.5 text-blue-500" />;
      case "linkedin_jobs":
        return <Briefcase className="h-3.5 w-3.5 text-sky-500" />;
      case "linkedin_hashtag":
        return <Hash className="h-3.5 w-3.5 text-indigo-500" />;
      case "url":
      default:
        return <Globe className="h-3.5 w-3.5 text-emerald-500" />;
    }
  }

  const completedCount = items.filter((i) => i.isDoneToday).length;

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-6 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-border/60">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-500">
            <Moon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold tracking-tight">
                Before Bed Routine
              </h2>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-foreground">
                {completedCount} / {items.length} done
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Nightly checklist resets daily. Daily streaks track consistency.
            </p>
          </div>
        </div>
      </div>

      {/* Checklist items list */}
      <div className="mt-4 space-y-3.5">
        {items.map((item) => {
          return (
            <div
              key={item.id}
              className={`rounded-xl border p-3.5 sm:p-4 transition-all duration-150 ${
                item.isDoneToday
                  ? "bg-secondary/40 border-primary/30"
                  : "bg-background/60 border-border hover:border-border/90"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                {/* Checkbox and Title */}
                <label className="flex items-center gap-3 cursor-pointer select-none flex-1">
                  <div className="relative flex items-center">
                    <input
                      type="checkbox"
                      checked={item.isDoneToday}
                      onChange={() => handleToggle(item.id, item.isDoneToday)}
                      className="sr-only"
                    />
                    <div
                      className={`h-5 w-5 rounded-md border flex items-center justify-center transition-colors ${
                        item.isDoneToday
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-border hover:border-primary/60 bg-background"
                      }`}
                    >
                      {item.isDoneToday && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </div>
                  </div>

                  <div>
                    <span
                      className={`text-xs sm:text-sm font-semibold transition-colors ${
                        item.isDoneToday
                          ? "text-muted-foreground line-through"
                          : "text-foreground"
                      }`}
                    >
                      {item.name}
                    </span>
                    {item.note && (
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {item.note}
                      </p>
                    )}
                  </div>
                </label>

                {/* Streak Badge */}
                <div
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold shrink-0 ${
                    item.streak > 0
                      ? "bg-amber-500/10 text-amber-500"
                      : "bg-muted text-muted-foreground"
                  }`}
                  title={`${item.streak} days consecutive completion`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>
                    {item.streak} {item.streak === 1 ? "day" : "days"}
                  </span>
                </div>
              </div>

              {/* Saved Searches Attached to this Checklist Item */}
              {item.searches && item.searches.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-border/40 space-y-2">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Saved Searches:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {item.searches.map((search) => {
                      const isCopied = copiedSearchId === search.id;

                      return (
                        <div
                          key={search.id}
                          className="flex items-center gap-2 rounded-lg bg-card border border-border/80 px-2.5 py-1.5 text-xs shadow-sm hover:border-primary/40 transition"
                        >
                          <div className="flex items-center gap-1.5">
                            {getSearchKindIcon(search.kind)}
                            <span className="font-semibold text-foreground max-w-[160px] sm:max-w-[220px] truncate" title={search.text}>
                              {search.label}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 border-l border-border pl-2 shrink-0">
                            {/* Open button */}
                            <a
                              href={search.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10 transition"
                              title="Open in new tab"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>Open</span>
                            </a>

                            {/* Copy button */}
                            <button
                              type="button"
                              onClick={() => handleCopy(search.id, search.text)}
                              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
                              title="Copy search query"
                            >
                              {isCopied ? (
                                <>
                                  <CheckCheck className="h-3 w-3 text-emerald-500" />
                                  <span className="text-emerald-500 font-bold">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

