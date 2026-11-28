"use client";

import { useState, useEffect, useRef, useTransition } from "react";
import { Channel } from "@/db/schema";
import { ResumeSelect } from "../ResumeSelect";
import { Zap, Plus, Loader2 } from "lucide-react";
import { ToastEntry } from "../UndoToast";

interface EasyApplyCardProps {
  channel: Channel;
  count: number;
  resumes: string[];
  onSubmit: (formData: {
    channelId: number;
    company?: string;
    resume?: string;
    notes?: string;
  }) => Promise<ToastEntry | void>;
}

export function EasyApplyCard({
  channel,
  count,
  resumes,
  onSubmit,
}: EasyApplyCardProps) {
  const [company, setCompany] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedResume, setSelectedResume] = useState<string>("");
  const [isPending, startTransition] = useTransition();
  const companyInputRef = useRef<HTMLInputElement>(null);

  const storageKey = "sticky_defaults_Easy_apply";

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.resume) setSelectedResume(parsed.resume);
      } else if (resumes.length > 0) {
        setSelectedResume(resumes[0]);
      }
    } catch {}
  }, [resumes]);

  function updateResume(val: string) {
    setSelectedResume(val);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      localStorage.setItem(storageKey, JSON.stringify({ ...saved, resume: val }));
    } catch {}
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isPending) return;

    startTransition(async () => {
      await onSubmit({
        channelId: channel.id,
        company: company.trim() || undefined,
        resume: selectedResume.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      // Clear company and notes, keep sticky resume
      setCompany("");
      setNotes("");

      setTimeout(() => {
        companyInputRef.current?.focus();
      }, 50);
    });
  }

  return (
    <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 sm:p-5 shadow-sm hover:border-border/90 transition">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-500">
              <Zap className="h-4 w-4" />
            </div>
            <h3 className="text-sm sm:text-base font-bold tracking-tight">
              Easy Apply
            </h3>
          </div>
          <div className="flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-foreground">
            <span>{count}</span>
            <span className="text-[10px] text-muted-foreground font-normal">today</span>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-3.5 space-y-3">
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Company (optional)
            </label>
            <input
              ref={companyInputRef}
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Leave blank to log fast"
              className="w-full rounded-md border border-input bg-background py-1.5 px-2.5 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Resume Used
            </label>
            <ResumeSelect
              value={selectedResume}
              onChange={updateResume}
              options={resumes}
            />
          </div>

          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Extra notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. 1-click apply on Dice"
              className="w-full rounded-md border border-input bg-background py-1.5 px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isPending}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary py-2.5 px-4 text-xs sm:text-sm font-bold text-primary-foreground shadow hover:bg-primary/90 active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Logging...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 stroke-[3]" />
                  <span>+1 Easy Apply (Enter)</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

