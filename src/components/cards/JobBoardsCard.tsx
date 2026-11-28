"use client";

import { useState, useEffect } from "react";
import { Channel } from "@/db/schema";
import { ResumeSelect } from "../ResumeSelect";
import { Layers, Plus, Send, Loader2 } from "lucide-react";
import { ToastEntry } from "../UndoToast";

interface JobBoardBoxProps {
  channel: Channel;
  count: number;
  selectedResume: string;
  onBatchLog: (
    channelId: number,
    items: { company: string | null; role: string | null }[],
    resume: string
  ) => Promise<ToastEntry | void>;
}

function JobBoardBox({
  channel,
  count,
  selectedResume,
  onBatchLog,
}: JobBoardBoxProps) {
  const [text, setText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Compute non-empty lines
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const n = lines.length;

  async function handleLog() {
    if (isSubmitting) return;
    setIsSubmitting(true);

    const items =
      lines.length > 0
        ? lines.map((line) => {
          const dashIdx = line.indexOf(" - ");
          if (dashIdx !== -1) {
            return {
              company: line.slice(0, dashIdx).trim() || null,
              role: line.slice(dashIdx + 3).trim() || null,
            };
          }
          return {
            company: line.trim() || null,
            role: null,
          };
        })
        : [];

    try {
      await onBatchLog(channel.id, items, selectedResume);
      setText("");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleLog();
    }
  }

  return (
    <div className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-3.5 shadow-sm hover:border-primary/40 transition">
      <div>
        {/* Box Header */}
        <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-border/60">
          <span className="text-xs sm:text-sm font-bold text-foreground truncate pr-1">
            {channel.name}
          </span>
          <span className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-bold text-foreground">
            <span>{count}</span>
            <span className="text-[9px] text-muted-foreground font-normal">today</span>
          </span>
        </div>

        {/* Text Area */}
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Company - Role (one per line)&#10;Ctrl+Enter submits"
          className="w-full rounded-md border border-input bg-background p-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
        />
      </div>

      {/* Action Button */}
      <div className="mt-2.5 pt-1">
        <button
          type="button"
          onClick={handleLog}
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary/10 hover:bg-primary hover:text-primary-foreground text-primary py-2 px-3 text-xs font-bold transition active:scale-[0.98] cursor-pointer disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Logging...</span>
            </>
          ) : n > 0 ? (
            <>
              <Send className="h-3 w-3" />
              <span>Log {n} {n === 1 ? "entry" : "entries"}</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5 stroke-[3]" />
              <span>Log 1 blank entry</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

interface JobBoardsCardProps {
  channels: Channel[];
  channelCounts: Record<number, number>;
  resumes: string[];
  onBatchLog: (
    channelId: number,
    items: { company: string | null; role: string | null }[],
    resume: string
  ) => Promise<ToastEntry | void>;
}

export function JobBoardsCard({
  channels,
  channelCounts,
  resumes,
  onBatchLog,
}: JobBoardsCardProps) {
  const [selectedResume, setSelectedResume] = useState<string>("");

  const storageKey = "sticky_defaults_Job_boards";

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.resume) setSelectedResume(parsed.resume);
      } else if (resumes.length > 0) {
        setSelectedResume(resumes[0]);
      }
    } catch { }
}, [resumes]);

function updateResume(val: string) {
  setSelectedResume(val);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    localStorage.setItem(storageKey, JSON.stringify({ ...saved, resume: val }));
  } catch { }
}

const totalJobBoardsToday = channels.reduce(
  (sum, ch) => sum + (channelCounts[ch.id] || 0),
  0
);

return (
    <div className="col-span-1 md:col-span-2 lg:col-span-3 rounded-xl border border-border bg-card p-4 sm:p-5 shadow-sm">
      {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border/60 gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-500">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold tracking-tight">Job Boards</h3>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-foreground">
                  {totalJobBoardsToday} total today
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Paste &quot;Company - Role&quot; per line or click to log blank entries. Ctrl+Enter submits.
              </p>
            </div>
          </div>

            {/* Sticky Resume selector (no found-via per spec) */}
            <div className="flex items-center gap-2 text-xs min-w-[200px]">
              <span className="text-[11px] font-medium text-muted-foreground shrink-0">
                Resume Used:
              </span>
              <ResumeSelect
                value={selectedResume}
                onChange={updateResume}
                options={resumes}
                className="flex-1"
              />
            </div>
          </div>

            {/* Responsive Grid: 4 per row on desktop, 3 on tablet, 1-2 on mobile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 mt-4">
              {channels.map((ch) => (
                <JobBoardBox
                  key={ch.id}
                  channel={ch}
                  count={channelCounts[ch.id] || 0}
                  selectedResume={selectedResume}
                  onBatchLog={onBatchLog}
                />
              ))}
            </div>
          </div>
          );
}
