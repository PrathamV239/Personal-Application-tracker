"use client";

import { useState, useTransition } from "react";
import {
  OpenFollowupItem,
  DoneFollowupItem,
  FollowupHistoryItem,
  actOnFollowup,
  undoFollowupAction,
  rescheduleFollowup,
  getFollowupHistory,
  fastForwardFollowupToToday,
} from "@/actions/followups";
import { diffDaysIST, formatISTDate, addDaysIST } from "@/lib/date";
import {
  Bell,
  CheckCircle2,
  MessageCircleReply,
  XCircle,
  Copy,
  Check,
  Calendar,
  Undo2,
  Clock,
  History,
  CalendarRange,
  FlaskConical,
  Search,
  Filter,
  User,
  Loader2,
  ChevronRight,
} from "lucide-react";

interface FollowupsPageClientProps {
  initialData: {
    today: string;
    openItems: OpenFollowupItem[];
    doneItemsToday: DoneFollowupItem[];
    upcomingByDate: Record<string, OpenFollowupItem[]>;
    followedUpCountToday: number;
    channels: { id: number; name: string }[];
  };
}

export function FollowupsPageClient({ initialData }: FollowupsPageClientProps) {
  const [activeTab, setActiveTab] = useState<"today" | "upcoming" | "history">("today");
  const [openItems, setOpenItems] = useState<OpenFollowupItem[]>(initialData.openItems);
  const [doneItems, setDoneItems] = useState<DoneFollowupItem[]>(initialData.doneItemsToday);
  const [todayFilter, setTodayFilter] = useState<"all" | "todo" | "done">("all");

  // History state
  const [historyItems, setHistoryItems] = useState<FollowupHistoryItem[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [histCompany, setHistCompany] = useState("");
  const [histChannel, setHistChannel] = useState<number | undefined>();
  const [histAction, setHistAction] = useState<"followed_up" | "replied" | "dropped" | undefined>();
  const [histStart, setHistStart] = useState("");
  const [histEnd, setHistEnd] = useState("");

  // Dev testing helper state
  const [simulating, setSimulating] = useState(false);
  const [simMessage, setSimMessage] = useState<string | null>(null);

  // Copied state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Pending action tracking
  const [actingId, setActingId] = useState<string | null>(null);
  const [undoingLogId, setUndoingLogId] = useState<number | null>(null);

  // Reschedule state: map of entryId -> date string
  const [rescheduleDates, setRescheduleDates] = useState<Record<string, string>>({});
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);

  // Copy helper
  function handleCopy(id: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 2000);
  }

  // Act on an open item
  async function handleAction(
    item: OpenFollowupItem,
    action: "followed_up" | "got_reply" | "drop"
  ) {
    if (actingId) return;
    setActingId(item.id);

    // Optimistic: remove from openItems, prepend to doneItems
    setOpenItems((prev) => prev.filter((i) => i.id !== item.id));

    const optimisticLog: DoneFollowupItem = {
      logId: Date.now(), // temporary id
      entryId: item.id,
      action: action === "got_reply" ? "replied" : action === "drop" ? "dropped" : "followed_up",
      company: item.company,
      role: item.role,
      contact: item.contact,
      channelName: item.channelName,
      channelCard: item.channelCard,
      doneOn: initialData.today,
      createdAt: new Date(),
      followUpsDone: action === "followed_up" ? item.followUpsDone + 1 : item.followUpsDone,
      followupMax: item.followupMax,
    };
    setDoneItems((prev) => [optimisticLog, ...prev]);

    try {
      const res = await actOnFollowup({ entryId: item.id, action });
      // Update with real log ID from DB
      setDoneItems((prev) =>
        prev.map((l) => (l.logId === optimisticLog.logId ? { ...l, logId: res.logId } : l))
      );
    } catch (err) {
      console.error("Action failed:", err);
      // Rollback
      setOpenItems((prev) => [...prev, item]);
      setDoneItems((prev) => prev.filter((l) => l.logId !== optimisticLog.logId));
    } finally {
      setActingId(null);
    }
  }

  // Undo an action done today
  async function handleUndo(doneItem: DoneFollowupItem) {
    if (undoingLogId) return;
    setUndoingLogId(doneItem.logId);

    // Optimistic: remove from doneItems, add back to openItems
    setDoneItems((prev) => prev.filter((l) => l.logId !== doneItem.logId));
    const restoredItem: OpenFollowupItem = {
      id: doneItem.entryId,
      company: doneItem.company,
      role: doneItem.role,
      contact: doneItem.contact,
      appliedOn: initialData.today,
      followUpDue: initialData.today,
      followUpsDone: Math.max(0, doneItem.followUpsDone - (doneItem.action === "followed_up" ? 1 : 0)),
      followupMax: doneItem.followupMax,
      followupGapDays: 4,
      channelName: doneItem.channelName,
      channelCard: doneItem.channelCard,
    };
    setOpenItems((prev) => [restoredItem, ...prev]);

    try {
      await undoFollowupAction(doneItem.logId);
    } catch (err) {
      console.error("Undo failed:", err);
      // Rollback
      setDoneItems((prev) => [doneItem, ...prev]);
      setOpenItems((prev) => prev.filter((i) => i.id !== doneItem.entryId));
    } finally {
      setUndoingLogId(null);
    }
  }

  // Reschedule date change
  async function handleReschedule(entryId: string) {
    const newDate = rescheduleDates[entryId];
    if (!newDate) return;

    setReschedulingId(entryId);
    const item = openItems.find((i) => i.id === entryId);

    // Optimistic removal from today's list if date is in future
    if (newDate > initialData.today) {
      setOpenItems((prev) => prev.filter((i) => i.id !== entryId));
    }

    try {
      await rescheduleFollowup({ entryId, newDueDate: newDate });
    } catch (err) {
      console.error("Reschedule failed:", err);
      if (item && newDate > initialData.today) {
        setOpenItems((prev) => [item, ...prev]);
      }
    } finally {
      setReschedulingId(null);
    }
  }

  // Fetch history when history tab is opened or filtered
  async function loadHistory(filters?: {
    startDate?: string;
    endDate?: string;
    company?: string;
    channelId?: number;
    action?: "followed_up" | "replied" | "dropped";
  }) {
    setHistoryLoading(true);
    try {
      const data = await getFollowupHistory(filters);
      setHistoryItems(data);
      setHistoryLoaded(true);
    } catch (err) {
      console.error("Load history failed:", err);
    } finally {
      setHistoryLoading(false);
    }
  }

  function handleTabChange(tab: "today" | "upcoming" | "history") {
    setActiveTab(tab);
    if (tab === "history" && !historyLoaded) {
      loadHistory();
    }
  }

  // Dev simulation helper
  async function handleSimulateDue() {
    if (simulating) return;
    setSimulating(true);
    setSimMessage(null);
    try {
      await fastForwardFollowupToToday();
      setSimMessage("Fast-forwarded an entry to today! Refreshing...");
      window.location.reload();
    } catch (err: unknown) {
      setSimMessage(
        err instanceof Error
          ? err.message
          : "Could not simulate due follow-up (no active applied entries exist yet)."
      );
    } finally {
      setSimulating(false);
    }
  }

  // Progress metrics for Today tab
  const totalY = openItems.length + doneItems.length;
  const doneX = doneItems.length;
  const progressPct = totalY > 0 ? Math.round((doneX / totalY) * 100) : 100;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border/80 gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
            <Bell className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Follow-ups Hub
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Manage due reminders, preview the next 14 days, and audit full action history.
            </p>
          </div>
        </div>

        {/* Dev test button (hidden in production) */}
        {process.env.NODE_ENV !== "production" && (
        <button
          onClick={handleSimulateDue}
          disabled={simulating}
          title="Dev Helper: Move an entry's follow-up due date to today to test without waiting 3 days"
          className="flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-dashed border-border hover:border-primary/60 bg-background hover:bg-secondary/60 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer disabled:opacity-50"
        >
          <FlaskConical className="h-4 w-4 text-amber-500" />
          <span>{simulating ? "Simulating..." : "Test Due Today"}</span>
        </button>
        )}
      </div>

      {simMessage && (
        <div className="rounded-lg bg-secondary/80 p-2.5 text-xs text-foreground font-medium animate-in fade-in">
          {simMessage}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-border/80 gap-2">
        <button
          onClick={() => handleTabChange("today")}
          className={`flex items-center gap-2 pb-2.5 px-3 text-sm font-semibold border-b-2 transition cursor-pointer ${activeTab === "today"
              ? "border-primary text-primary font-bold"
              : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
        >
          <Clock className="h-4 w-4" />
          <span>Today</span>
          {openItems.length > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive text-[11px] font-extrabold text-white px-1.5 animate-pulse">
              {openItems.length}
            </span>
          )}
        </button>

        <button
          onClick={() => handleTabChange("upcoming")}
          className={`flex items-center gap-2 pb-2.5 px-3 text-sm font-semibold border-b-2 transition cursor-pointer ${activeTab === "upcoming"
              ? "border-primary text-primary font-bold"
              : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
        >
          <CalendarRange className="h-4 w-4" />
          <span>Upcoming (14 Days)</span>
        </button>

        <button
          onClick={() => handleTabChange("history")}
          className={`flex items-center gap-2 pb-2.5 px-3 text-sm font-semibold border-b-2 transition cursor-pointer ${activeTab === "history"
              ? "border-primary text-primary font-bold"
              : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
        >
          <History className="h-4 w-4" />
          <span>Action History</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: TODAY (Default) */}
      {/* ========================================================================= */}
      {activeTab === "today" && (
        <div className="space-y-5">
          {/* Progress bar banner */}
          <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs sm:text-sm font-bold text-foreground">
                Today&apos;s Follow-up Progress
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-foreground">
                <span className="text-primary text-base font-black">{doneX}</span> of{" "}
                <span className="font-bold">{totalY}</span> done{" "}
                <span className="text-xs text-muted-foreground font-normal">
                  ({progressPct}%)
                </span>
              </span>
            </div>
            <div className="h-2.5 w-full bg-secondary rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Filter buttons */}
            <div className="flex items-center gap-2 mt-4 pt-3 border-t border-border/50 text-xs">
              <span className="text-muted-foreground font-medium">Filter list:</span>
              <div className="flex rounded-lg bg-secondary/60 p-0.5">
                {(["all", "todo", "done"] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setTodayFilter(mode)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold capitalize transition cursor-pointer ${todayFilter === mode
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    {mode === "all" ? `All (${totalY})` : mode === "todo" ? `To do (${openItems.length})` : `Done (${doneItems.length})`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* List of open items and done items */}
          <div className="space-y-3">
            {/* Show Open Items if filter is 'all' or 'todo' */}
            {(todayFilter === "all" || todayFilter === "todo") &&
              openItems.map((item) => {
                const daysSinceSent = diffDaysIST(item.appliedOn, initialData.today);
                const dueDate = item.followUpDue ?? initialData.today;
                const isOverdue = dueDate < initialData.today;
                const overdueDays = isOverdue ? diffDaysIST(dueDate, initialData.today) : 0;
                const isActing = actingId === item.id;
                const round = item.followUpsDone + 1;
                const contactsText = item.contact || "";

                return (
                  <div
                    key={item.id}
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl border border-border/90 bg-card p-4 sm:p-5 shadow-sm hover:border-primary/50 transition"
                  >
                    {/* Item Details */}
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-foreground truncate">
                          {item.company || "Unnamed Company"}
                        </h3>
                        {item.role && (
                          <span className="text-xs font-medium text-muted-foreground">
                            • {item.role}
                          </span>
                        )}
                        <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold text-foreground">
                          {item.channelName}
                        </span>
                        <span className="rounded-md bg-amber-500/10 text-amber-500 px-2 py-0.5 text-[11px] font-bold">
                          Follow-up {round} of {item.followupMax}
                        </span>

                        {/* Overdue tag in red */}
                        {isOverdue && (
                          <span className="rounded-md bg-destructive/15 text-destructive border border-destructive/30 px-2 py-0.5 text-[11px] font-extrabold animate-pulse">
                            overdue {overdueDays} day{overdueDays === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span>
                          Sent {formatISTDate(item.appliedOn)} (
                          {daysSinceSent === 0
                            ? "today"
                            : `${daysSinceSent} day${daysSinceSent === 1 ? "" : "s"} ago`}
                          )
                        </span>
                      </div>

                      {/* Contacts Box + Copy Button */}
                      {contactsText && (
                        <div className="mt-2 rounded-lg bg-secondary/40 p-2.5 text-xs text-foreground/90 border border-border/50 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1 font-semibold text-[10px] text-muted-foreground uppercase tracking-wider mb-1">
                              <User className="h-3 w-3" />
                              <span>Contacts:</span>
                            </div>
                            <div className="whitespace-pre-line font-mono text-[11px] leading-relaxed select-all">
                              {contactsText}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleCopy(item.id, contactsText)}
                            className="flex items-center gap-1 self-start rounded border border-border/80 bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition shrink-0 cursor-pointer"
                          >
                            {copiedId === item.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-500" />
                                <span className="text-emerald-500 font-bold">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy contacts</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Actions Area */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0">
                      {/* Followed up button */}
                      <button
                        onClick={() => handleAction(item, "followed_up")}
                        disabled={isActing}
                        className="flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground py-2 px-3 text-xs font-bold transition shadow-sm active:scale-95 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Followed up</span>
                      </button>

                      {/* Got reply button */}
                      <button
                        onClick={() => handleAction(item, "got_reply")}
                        disabled={isActing}
                        className="flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-2.5 text-xs font-bold transition shadow-sm active:scale-95 cursor-pointer disabled:opacity-50"
                      >
                        <MessageCircleReply className="h-3.5 w-3.5" />
                        <span>Got reply</span>
                      </button>

                      {/* Drop button */}
                      <button
                        onClick={() => handleAction(item, "drop")}
                        disabled={isActing}
                        className="flex items-center gap-1 rounded-lg border border-border hover:border-destructive/40 bg-secondary/40 hover:bg-destructive/10 text-muted-foreground hover:text-destructive py-2 px-2.5 text-xs font-semibold transition active:scale-95 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Drop</span>
                      </button>

                      {/* Reschedule Date Picker */}
                      <div className="flex items-center gap-1 pl-1">
                        <input
                          type="date"
                          value={rescheduleDates[item.id] || dueDate}
                          min={initialData.today}
                          onChange={(e) =>
                            setRescheduleDates((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                        {rescheduleDates[item.id] &&
                          rescheduleDates[item.id] !== dueDate && (
                            <button
                              onClick={() => handleReschedule(item.id)}
                              disabled={reschedulingId === item.id}
                              className="rounded-md bg-secondary hover:bg-secondary/80 text-foreground px-2 py-1.5 text-xs font-semibold transition cursor-pointer"
                            >
                              {reschedulingId === item.id ? "Saving..." : "Snooze"}
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                );
              })}

            {/* Show Done Items if filter is 'all' or 'done' */}
            {(todayFilter === "all" || todayFilter === "done") &&
              doneItems.map((doneItem) => {
                const isUndoing = undoingLogId === doneItem.logId;

                return (
                  <div
                    key={doneItem.logId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/50 bg-secondary/30 p-4 transition opacity-85 hover:opacity-100"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {doneItem.action === "followed_up" ? (
                          <span className="flex items-center gap-1 rounded-md bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 px-2 py-0.5 text-xs font-bold">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Followed up today</span>
                          </span>
                        ) : doneItem.action === "replied" ? (
                          <span className="flex items-center gap-1 rounded-md bg-blue-500/15 text-blue-500 border border-blue-500/30 px-2 py-0.5 text-xs font-bold">
                            <MessageCircleReply className="h-3 w-3" />
                            <span>Replied</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 rounded-md bg-muted text-muted-foreground border border-border px-2 py-0.5 text-xs font-bold">
                            <XCircle className="h-3 w-3" />
                            <span>Dropped</span>
                          </span>
                        )}

                        <h4 className="text-sm font-semibold text-foreground">
                          {doneItem.company || "Unnamed Company"}
                        </h4>
                        <span className="text-xs text-muted-foreground">
                          ({doneItem.channelName})
                        </span>
                      </div>

                      {doneItem.contact && (
                        <p className="text-xs text-muted-foreground font-mono truncate max-w-md">
                          {doneItem.contact}
                        </p>
                      )}
                    </div>

                    {/* Undo Button */}
                    <button
                      onClick={() => handleUndo(doneItem)}
                      disabled={isUndoing}
                      className="flex items-center gap-1 self-start sm:self-auto rounded-lg border border-border/80 hover:bg-secondary text-foreground py-1.5 px-3 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>{isUndoing ? "Reverting..." : "Undo"}</span>
                    </button>
                  </div>
                );
              })}

            {/* Empty State */}
            {totalY === 0 && (
              <div className="rounded-xl border border-border/60 bg-secondary/20 p-10 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                <h4 className="text-sm font-bold text-foreground">All caught up!</h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  No open follow-ups due today. Log outreach entries and reminders will appear here when due.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: UPCOMING (14 Days) */}
      {/* ========================================================================= */}
      {activeTab === "upcoming" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-border bg-card p-4">
            <h3 className="text-sm font-bold text-foreground">
              Follow-ups Scheduled for the Next 14 Days
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Preview scheduled touches day by day so you can prepare your outreach pipeline.
            </p>
          </div>

          {Object.keys(initialData.upcomingByDate).length === 0 ? (
            <div className="rounded-xl border border-border/60 bg-secondary/20 p-10 text-center">
              <Calendar className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
              <h4 className="text-sm font-bold text-foreground">No upcoming follow-ups</h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                No entries scheduled for follow-up in the next 14 days.
              </p>
            </div>
          ) : (
            Object.entries(initialData.upcomingByDate)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([dueDate, groupItems]) => {
                const daysUntil = diffDaysIST(initialData.today, dueDate);

                return (
                  <div key={dueDate} className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground px-1">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      <span>{formatISTDate(dueDate)}</span>
                      <span className="text-muted-foreground font-normal">
                        ({daysUntil === 1 ? "Tomorrow" : `in ${daysUntil} days`})
                      </span>
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold ml-1">
                        {groupItems.length} {groupItems.length === 1 ? "item" : "items"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {groupItems.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-border/80 bg-card p-3.5 shadow-sm space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-foreground truncate">
                              {item.company || "Unnamed Company"}
                            </span>
                            <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-semibold text-foreground">
                              {item.channelName}
                            </span>
                          </div>

                          {item.role && (
                            <p className="text-xs text-muted-foreground truncate">
                              {item.role}
                            </p>
                          )}

                          {item.contact && (
                            <div className="rounded bg-secondary/40 p-2 text-[11px] font-mono whitespace-pre-line text-foreground/90 border border-border/40">
                              {item.contact}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: ACTION HISTORY */}
      {/* ========================================================================= */}
      {activeTab === "history" && (
        <div className="space-y-5">
          {/* Filters Bar */}
          <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-foreground mb-1">
              <Filter className="h-3.5 w-3.5 text-primary" />
              <span>Filter History</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              {/* Company search */}
              <div>
                <label className="text-[10px] text-muted-foreground block mb-1">Company</label>
                <input
                  type="text"
                  placeholder="Filter by company..."
                  value={histCompany}
                  onChange={(e) => setHistCompany(e.target.value)}
                  className="w-full rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* Channel filter */}
              <div>
                <label className="text-[10px] text-muted-foreground block mb-1">Channel</label>
                <select
                  value={histChannel || ""}
                  onChange={(e) => setHistChannel(e.target.value ? Number(e.target.value) : undefined)}
                  className="w-full rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="">All Channels</option>
                  {initialData.channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Outcome / Action */}
              <div>
                <label className="text-[10px] text-muted-foreground block mb-1">Outcome</label>
                <select
                  value={histAction || ""}
                  onChange={(e) =>
                    setHistAction((e.target.value as any) || undefined)
                  }
                  className="w-full rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="">All Outcomes</option>
                  <option value="followed_up">Followed up</option>
                  <option value="replied">Replied</option>
                  <option value="dropped">Dropped</option>
                </select>
              </div>

              {/* Start Date */}
              <div>
                <label className="text-[10px] text-muted-foreground block mb-1">From Date</label>
                <input
                  type="date"
                  value={histStart}
                  onChange={(e) => setHistStart(e.target.value)}
                  className="w-full rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* End Date & Apply Button */}
              <div>
                <label className="text-[10px] text-muted-foreground block mb-1">To Date</label>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={histEnd}
                    onChange={(e) => setHistEnd(e.target.value)}
                    className="w-full rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  <button
                    onClick={() =>
                      loadHistory({
                        company: histCompany || undefined,
                        channelId: histChannel,
                        action: histAction,
                        startDate: histStart || undefined,
                        endDate: histEnd || undefined,
                      })
                    }
                    className="rounded-md bg-primary hover:bg-primary/90 text-primary-foreground px-3 py-1.5 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Filter
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* History List */}
          {historyLoading ? (
            <div className="p-8 text-center">
              <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p className="text-xs text-muted-foreground mt-2">Loading action history...</p>
            </div>
          ) : historyItems.length === 0 ? (
            <div className="rounded-xl border border-border/60 bg-secondary/20 p-10 text-center">
              <History className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
              <h4 className="text-sm font-bold text-foreground">No history records found</h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Actions taken on follow-ups will be recorded and searchable here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {historyItems.map((h) => (
                <div
                  key={h.logId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/70 bg-card p-3.5 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    {h.action === "followed_up" ? (
                      <span className="flex items-center gap-1 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 px-2 py-0.5 text-xs font-bold shrink-0">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Followed up</span>
                      </span>
                    ) : h.action === "replied" ? (
                      <span className="flex items-center gap-1 rounded bg-blue-500/15 text-blue-500 border border-blue-500/30 px-2 py-0.5 text-xs font-bold shrink-0">
                        <MessageCircleReply className="h-3 w-3" />
                        <span>Replied</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded bg-muted text-muted-foreground border border-border px-2 py-0.5 text-xs font-bold shrink-0">
                        <XCircle className="h-3 w-3" />
                        <span>Dropped</span>
                      </span>
                    )}

                    <div>
                      <span className="text-sm font-bold text-foreground mr-1.5">
                        {h.company || "Unnamed Company"}
                      </span>
                      {h.role && (
                        <span className="text-xs text-muted-foreground">• {h.role}</span>
                      )}
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-foreground ml-2">
                        {h.channelName}
                      </span>
                    </div>
                  </div>

                  <span className="text-xs text-muted-foreground font-medium shrink-0">
                    {formatISTDate(h.doneOn)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
