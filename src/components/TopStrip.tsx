"use client";

import Link from "next/link";
import { Flame, Bell, Target, ArrowRight } from "lucide-react";

interface TopStripProps {
  todayTotal: number;
  dailyTarget: number;
  currentStreak: number;
  openDueCount: number;
  followedUpCountToday: number;
}

export function TopStrip({
  todayTotal,
  dailyTarget,
  currentStreak,
  openDueCount,
  followedUpCountToday,
}: TopStripProps) {
  const percentage = Math.min(
    Math.round((todayTotal / (dailyTarget || 1)) * 100),
    100
  );

  return (
    <div className="w-full rounded-xl border border-border bg-card p-4 sm:p-5 shadow-sm">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
        {/* Progress vs Target */}
        <div className="md:col-span-2">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
              <Target className="h-4 w-4 text-primary" />
              <span>Today&apos;s Target</span>
            </div>
            <div className="text-xs sm:text-sm font-bold text-foreground">
              <span className="text-primary text-base font-extrabold">{todayTotal}</span>
              <span className="text-muted-foreground"> / {dailyTarget} applied</span>
              <span className="text-xs text-muted-foreground ml-1.5">({percentage}%)</span>
            </div>
          </div>
          <div className="h-2.5 w-full bg-secondary rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500 ease-out"
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>

        {/* Current Streak */}
        <div className="flex items-center gap-3 bg-secondary/40 rounded-lg p-2.5 px-3">
          <div
            className={`p-2 rounded-md ${
              currentStreak > 0
                ? "bg-amber-500/15 text-amber-500"
                : "bg-muted text-muted-foreground"
            }`}
          >
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
              Streak
            </div>
            <div className="text-sm sm:text-base font-bold text-foreground">
              {currentStreak} {currentStreak === 1 ? "day" : "days"}
            </div>
          </div>
        </div>

        {/* Follow-ups Tile: "N to go · M done" linking to /followups */}
        <Link
          href="/followups"
          className="flex items-center justify-between bg-secondary/40 hover:bg-secondary/70 rounded-lg p-2.5 px-3 transition-colors cursor-pointer group"
          title="Open Follow-ups page"
        >
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-md transition-colors ${
                openDueCount > 0
                  ? "bg-destructive/15 text-destructive group-hover:bg-destructive/25 animate-pulse"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                Follow-ups
              </div>
              <div className="text-xs sm:text-sm font-bold">
                <span className={openDueCount > 0 ? "text-destructive font-black" : "text-foreground"}>
                  {openDueCount} to go
                </span>
                <span className="text-muted-foreground mx-1">·</span>
                <span className="text-emerald-500 font-bold">{followedUpCountToday} done</span>
              </div>
            </div>
          </div>

          <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />
        </Link>
      </div>
    </div>
  );
}
