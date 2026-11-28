"use client";

import { useState, useEffect } from "react";
import { Channel } from "@/db/schema";
import { Plus, Zap } from "lucide-react";
import { ToastEntry } from "../UndoToast";

interface TapCardProps {
  channel: Channel;
  count: number;
  resumes: string[];
  foundViaOptions: string[];
  onTap: (channelId: number, resume?: string, foundVia?: string) => Promise<ToastEntry | void>;
}

export function TapCard({
  channel,
  count,
  resumes,
  foundViaOptions,
  onTap,
}: TapCardProps) {
  const [selectedResume, setSelectedResume] = useState<string>("");
  const [selectedFoundVia, setSelectedFoundVia] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const storageKey = `sticky_defaults_${channel.card}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.resume) setSelectedResume(parsed.resume);
        if (parsed.foundVia) setSelectedFoundVia(parsed.foundVia);
      } else {
        if (resumes.length > 0) setSelectedResume(resumes[0]);
        if (foundViaOptions.length > 0) setSelectedFoundVia(foundViaOptions[0]);
      }
    } catch {
      // fallback
    }
  }, [storageKey, resumes, foundViaOptions]);

  function updateResume(val: string) {
    setSelectedResume(val);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      localStorage.setItem(storageKey, JSON.stringify({ ...saved, resume: val }));
    } catch {}
  }

  function updateFoundVia(val: string) {
    setSelectedFoundVia(val);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      localStorage.setItem(storageKey, JSON.stringify({ ...saved, foundVia: val }));
    } catch {}
  }

  async function handleClick() {
    if (loading) return;
    setLoading(true);
    try {
      await onTap(channel.id, selectedResume, selectedFoundVia);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 shadow-sm hover:border-border/90 transition">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-border/50">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-500">
              <Zap className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-semibold tracking-tight">{channel.name}</h3>
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-foreground">
            <span>{count}</span>
            <span className="text-[10px] text-muted-foreground font-normal">today</span>
          </div>
        </div>

        {/* Sticky dropdown defaults */}
        <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
          <div>
            <label className="text-[10px] font-medium text-muted-foreground block mb-1">
              Resume
            </label>
            <select
              value={selectedResume}
              onChange={(e) => updateResume(e.target.value)}
              className="w-full rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">None</option>
              {resumes.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] font-medium text-muted-foreground block mb-1">
              Found via
            </label>
            <select
              value={selectedFoundVia}
              onChange={(e) => updateFoundVia(e.target.value)}
              className="w-full rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">None</option>
              {foundViaOptions.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Tap button */}
      <div className="mt-4 pt-2">
        <button
          onClick={handleClick}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 px-4 text-sm font-bold text-primary-foreground shadow hover:bg-primary/90 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
        >
          <Plus className="h-4 w-4 stroke-[3]" />
          <span>+1 {channel.name}</span>
        </button>
      </div>
    </div>
  );
}

