"use client";

import { useState, useTransition } from "react";
import { CalendarMonthData, CalendarDayData } from "@/actions/calendar";
import { formatISTDate, diffDaysIST } from "@/lib/date";
import {
  ChevronLeft,
  ChevronRight,
  Target,
  CheckCircle2,
  Bell,
  X,
  Briefcase,
  MessageCircleReply,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WEEKDAYS_FULL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

interface CalendarPageClientProps {
  initialData: CalendarMonthData;
}

async function fetchMonthData(year: number, month: number): Promise<CalendarMonthData> {
  // We call the server action via a client-triggered fetch by dynamic import
  // Actually we'll use a route approach — but server actions can be called directly!
  const { getCalendarMonthData } = await import("@/actions/calendar");
  return getCalendarMonthData(year, month);
}

export function CalendarPageClient({ initialData }: CalendarPageClientProps) {
  const [data, setData] = useState<CalendarMonthData>(initialData);
  const [selectedDay, setSelectedDay] = useState<CalendarDayData | null>(null);
  const [isPending, startTransition] = useTransition();

  const { year, month, today, dailyTarget, days, monthTotalApplications, monthTotalFollowups, bestDay } = data;

  function navigate(delta: number) {
    startTransition(async () => {
      let newMonth = month + delta;
      let newYear = year;
      if (newMonth > 12) { newMonth = 1; newYear++; }
      if (newMonth < 1) { newMonth = 12; newYear--; }
      const newData = await fetchMonthData(newYear, newMonth);
      setData(newData);
      setSelectedDay(null);
    });
  }

  // Leading blank cells so the grid starts on the correct weekday
  const firstDow = new Date(year, month - 1, 1).getDay(); // 0=Sun
  const blanks = Array.from({ length: firstDow });

  const todayParts = today.split("-").map(Number);
  const isCurrentMonth = year === todayParts[0] && month === todayParts[1];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border/80 gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            Calendar
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Applications and follow-ups by day, with daily target highlights.
          </p>
        </div>
      </div>

      {/* Month Navigation + Totals */}
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        {/* Nav row */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate(-1)}
            disabled={isPending}
            className="flex items-center justify-center h-9 w-9 rounded-lg border border-border hover:bg-secondary transition cursor-pointer disabled:opacity-50"
            title="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="text-center">
            <div className="text-base sm:text-lg font-bold text-foreground">
              {MONTHS[month - 1]} {year}
            </div>
            {isCurrentMonth && (
              <div className="text-[11px] text-muted-foreground">current month</div>
            )}
          </div>

          <button
            onClick={() => navigate(1)}
            disabled={isPending}
            className="flex items-center justify-center h-9 w-9 rounded-lg border border-border hover:bg-secondary transition cursor-pointer disabled:opacity-50"
            title="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Month Totals */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-border/50">
          <div className="flex items-center gap-2 rounded-lg bg-secondary/40 p-2.5 px-3">
            <Briefcase className="h-4 w-4 text-primary shrink-0" />
            <div>
              <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Applied</div>
              <div className="text-sm font-bold text-foreground">{monthTotalApplications}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-secondary/40 p-2.5 px-3">
            <Bell className="h-4 w-4 text-amber-500 shrink-0" />
            <div>
              <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Follow-ups</div>
              <div className="text-sm font-bold text-foreground">{monthTotalFollowups}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-secondary/40 p-2.5 px-3 col-span-2 sm:col-span-1">
            <Target className="h-4 w-4 text-emerald-500 shrink-0" />
            <div>
              <div className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide">Best Day</div>
              <div className="text-sm font-bold text-foreground">
                {bestDay
                  ? `${bestDay.count} apps · ${formatISTDate(bestDay.date)}`
                  : "—"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className={cn("rounded-xl border border-border bg-card shadow-sm overflow-hidden", isPending && "opacity-60 pointer-events-none")}>
        {/* Weekday Headers */}
        <div className="grid grid-cols-7 border-b border-border/80">
          {WEEKDAYS_FULL.map((d, i) => (
            <div
              key={i}
              className="text-center py-2 text-[10px] sm:text-xs font-semibold text-muted-foreground uppercase tracking-wider"
            >
              <span className="hidden sm:inline">{d}</span>
              <span className="sm:hidden">{WEEKDAYS_SHORT[i]}</span>
            </div>
          ))}
        </div>

        {/* Grid cells */}
        <div className="grid grid-cols-7">
          {/* Blank leading cells */}
          {blanks.map((_, i) => (
            <div key={`blank-${i}`} className="min-h-[72px] sm:min-h-[88px] border-b border-r border-border/30 bg-muted/10" />
          ))}

          {/* Day cells */}
          {days.map((day) => {
            const isFuture = day.date > today;
            const isToday = day.date === today;
            const isPast = day.date < today;
            const dayNum = Number(day.date.split("-")[2]);

            return (
              <button
                key={day.date}
                onClick={() => setSelectedDay(selectedDay?.date === day.date ? null : day)}
                className={cn(
                  "relative min-h-[72px] sm:min-h-[88px] border-b border-r border-border/30 p-1.5 sm:p-2 text-left transition cursor-pointer group",
                  "hover:bg-secondary/50",
                  isToday && "ring-2 ring-inset ring-primary",
                  day.hitTarget && "bg-emerald-500/8 hover:bg-emerald-500/15",
                  selectedDay?.date === day.date && "bg-secondary/60",
                  isFuture && "opacity-75"
                )}
              >
                {/* Day number */}
                <div className={cn(
                  "text-xs sm:text-sm font-bold leading-none mb-1.5",
                  isToday ? "text-primary" : isPast ? "text-foreground" : "text-muted-foreground"
                )}>
                  {dayNum}
                  {day.hitTarget && (
                    <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 align-middle" />
                  )}
                </div>

                {/* Chips — full labels on sm+, numbers only on xs */}
                <div className="space-y-0.5">
                  {!isFuture && day.appliedCount > 0 && (
                    <div className={cn(
                      "flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-semibold leading-none",
                      "bg-primary/10 text-primary"
                    )}>
                      <Briefcase className="h-2.5 w-2.5 shrink-0 hidden sm:block" />
                      <span className="hidden sm:inline">Applied </span>
                      <span>{day.appliedCount}</span>
                    </div>
                  )}

                  {!isFuture && day.followedUpCount > 0 && (
                    <div className="flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-semibold leading-none bg-amber-500/10 text-amber-500">
                      <Bell className="h-2.5 w-2.5 shrink-0 hidden sm:block" />
                      <span className="hidden sm:inline">Followed </span>
                      <span>{day.followedUpCount}</span>
                    </div>
                  )}

                  {isFuture && day.dueCount > 0 && (
                    <div className="flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-semibold leading-none bg-blue-500/10 text-blue-500">
                      <Bell className="h-2.5 w-2.5 shrink-0 hidden sm:block" />
                      <span className="hidden sm:inline">Due </span>
                      <span>{day.dueCount}</span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground px-1">
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded-full bg-primary" />
          <span>Applied</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded-full bg-amber-500" />
          <span>Follow-up done</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded-full bg-blue-500" />
          <span>Due (future)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded-full bg-emerald-500" />
          <span>Hit daily target ({dailyTarget})</span>
        </div>
      </div>

      {/* Detail Panel */}
      {selectedDay && (
        <DayDetailPanel day={selectedDay} onClose={() => setSelectedDay(null)} />
      )}
    </div>
  );
}

function DayDetailPanel({ day, onClose }: { day: CalendarDayData; onClose: () => void }) {
  const hasApps = day.applicationsByChannel.length > 0;
  const hasFollowups = day.followupsTaken.length > 0;
  const isFuture = day.date > new Date().toISOString().slice(0, 10);

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm p-4 sm:p-5 space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-200">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-foreground">
            {formatISTDate(day.date)}
          </h3>
          <p className="text-xs text-muted-foreground">
            {isFuture
              ? `${day.dueCount} follow-up${day.dueCount !== 1 ? "s" : ""} due`
              : `${day.appliedCount} applied · ${day.followedUpCount} followed up`}
          </p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 hover:bg-secondary transition cursor-pointer"
        >
          <X className="h-4 w-4 text-muted-foreground" />
        </button>
      </div>

      {/* Applications */}
      {hasApps && (
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
            Applications
          </h4>
          {day.applicationsByChannel.map((group) => (
            <div key={group.channelName} className="space-y-1.5">
              <div className="text-xs font-semibold text-foreground">
                {group.channelName}{" "}
                <span className="text-muted-foreground font-normal">
                  ({group.apps.length})
                </span>
              </div>
              <div className="space-y-1">
                {group.apps.map((app, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 rounded-lg bg-secondary/30 px-3 py-2 text-xs"
                  >
                    <Briefcase className="h-3 w-3 text-muted-foreground shrink-0" />
                    <span className="font-medium text-foreground">
                      {app.company || <span className="italic text-muted-foreground">No company</span>}
                    </span>
                    {app.role && (
                      <span className="text-muted-foreground">· {app.role}</span>
                    )}
                    {app.resume && (
                      <span className="ml-auto rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground shrink-0">
                        {app.resume}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Follow-ups Taken */}
      {hasFollowups && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
            Follow-ups Taken
          </h4>
          <div className="space-y-1">
            {day.followupsTaken.map((f, i) => (
              <div
                key={i}
                className="flex items-center gap-2 rounded-lg bg-secondary/30 px-3 py-2 text-xs"
              >
                {f.outcome === "followed_up" ? (
                  <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0" />
                ) : f.outcome === "replied" ? (
                  <MessageCircleReply className="h-3 w-3 text-blue-500 shrink-0" />
                ) : (
                  <XCircle className="h-3 w-3 text-muted-foreground shrink-0" />
                )}
                <span className="font-medium text-foreground">
                  {f.company || <span className="italic text-muted-foreground">Unknown</span>}
                </span>
                <span className="text-muted-foreground">· Round {f.round}</span>
                <span className={cn(
                  "ml-auto rounded px-1.5 py-0.5 text-[10px] font-bold shrink-0",
                  f.outcome === "followed_up"
                    ? "bg-emerald-500/15 text-emerald-500"
                    : f.outcome === "replied"
                    ? "bg-blue-500/15 text-blue-500"
                    : "bg-muted text-muted-foreground"
                )}>
                  {f.outcome === "followed_up" ? "Followed up" : f.outcome === "replied" ? "Replied" : "Dropped"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Future due count info */}
      {isFuture && day.dueCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg bg-blue-500/10 border border-blue-500/20 px-3 py-2.5 text-xs text-blue-500 font-medium">
          <Bell className="h-3.5 w-3.5 shrink-0" />
          <span>
            {day.dueCount} follow-up{day.dueCount !== 1 ? "s" : ""} scheduled for this day
          </span>
        </div>
      )}

      {/* Empty state */}
      {!hasApps && !hasFollowups && day.dueCount === 0 && (
        <p className="text-center text-xs text-muted-foreground py-4">
          Nothing recorded for this day.
        </p>
      )}
    </div>
  );
}

