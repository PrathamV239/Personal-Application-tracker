"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Layers,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteApplications,
  getApplicationsPage,
  updateApplication,
  type ApplicationFilters,
  type ApplicationRow,
  type ApplicationsPageData,
} from "@/actions/applications";
import {
  ENTRY_STATUSES,
  NO_RESUME_FILTER,
  STATUS_LABELS,
  type EntryStatus,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { STATUS_STYLES, shortDate } from "./StatusBadge";
import { ApplicationDrawer } from "./ApplicationDrawer";

interface Props {
  initialData: ApplicationsPageData;
}

const selectClass =
  "rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer";

export function ApplicationsPageClient({ initialData }: Props) {
  const [data, setData] = useState<ApplicationsPageData>(initialData);
  const [filters, setFilters] = useState<ApplicationFilters>({ page: 1, grouped: false });
  const [qInput, setQInput] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const requestRef = useRef(0);
  const firstRun = useRef(true);

  function load(next: ApplicationFilters) {
    setFilters(next);
    setError(null);
    const requestId = ++requestRef.current;
    startTransition(async () => {
      try {
        const result = await getApplicationsPage(next);
        if (requestId !== requestRef.current) return; // a newer request replaced this one
        setData(result);
        setSelected(new Set());
        setConfirmDelete(false);
      } catch (e) {
        if (requestId !== requestRef.current) return;
        setError(e instanceof Error ? e.message : "Could not load applications.");
      }
    });
  }

  // Debounced search box
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    const timer = setTimeout(() => {
      if ((filters.q ?? "") !== qInput.trim()) {
        load({ ...filters, q: qInput.trim() || undefined, page: 1 });
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qInput]);

  function setFilter(patch: Partial<ApplicationFilters>) {
    load({ ...filters, ...patch, page: 1 });
  }

  function clearFilters() {
    setQInput("");
    load({ page: 1, grouped: filters.grouped });
  }

  const hasFilters = Boolean(
    filters.channelId || filters.status || filters.resume || filters.foundVia || filters.from || filters.to || filters.q
  );

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const pageStart = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const pageEnd = Math.min(data.total, data.page * data.pageSize);

  const groups = useMemo(() => {
    if (!data.grouped) return [];
    const map = new Map<string, { key: string; label: string; rows: ApplicationRow[] }>();
    for (const row of data.rows) {
      const label = row.company?.trim() || "(no company)";
      const key = label.toLowerCase();
      const group = map.get(key) ?? { key, label, rows: [] };
      group.rows.push(row);
      map.set(key, group);
    }
    return Array.from(map.values());
  }, [data.rows, data.grouped]);

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setConfirmDelete(false);
  }

  const allVisibleSelected = data.rows.length > 0 && data.rows.every((r) => selected.has(r.id));

  function toggleSelectAll() {
    setSelected(allVisibleSelected ? new Set() : new Set(data.rows.map((r) => r.id)));
    setConfirmDelete(false);
  }

  function handleStatusChange(row: ApplicationRow, status: EntryStatus) {
    const previous = data.rows;
    setData((d) => ({
      ...d,
      rows: d.rows.map((r) =>
        r.id === row.id
          ? { ...r, status, followUpDue: status === "applied" ? r.followUpDue : null }
          : r
      ),
    }));
    startTransition(async () => {
      try {
        await updateApplication(row.id, { status });
      } catch (e) {
        setData((d) => ({ ...d, rows: previous }));
        setError(e instanceof Error ? e.message : "Could not update the status.");
      }
    });
  }

  function handleDeleteSelected() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const ids = Array.from(selected);
    startTransition(async () => {
      try {
        await deleteApplications(ids);
        const result = await getApplicationsPage(filters);
        setData(result);
        setSelected(new Set());
        setConfirmDelete(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not delete the entries.");
      }
    });
  }

  function handleRowSaved(updated: ApplicationRow) {
    setData((d) => ({ ...d, rows: d.rows.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)) }));
  }

  function handleRowDeleted(id: string) {
    setOpenId(null);
    load(filters);
    setSelected((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  function renderRow(row: ApplicationRow) {
    const overdue = row.followUpDue && row.followUpDue < data.today;
    const dueToday = row.followUpDue === data.today;
    return (
      <tr
        key={row.id}
        onClick={() => setOpenId(row.id)}
        className={cn(
          "border-t border-border/60 hover:bg-secondary/40 cursor-pointer transition",
          selected.has(row.id) && "bg-primary/5"
        )}
      >
        <td className="py-2 pl-3 pr-1 w-8" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={selected.has(row.id)}
            onChange={() => toggleSelect(row.id)}
            aria-label="Select entry"
            className="h-4 w-4 cursor-pointer accent-primary"
          />
        </td>
        <td className="py-2 px-2 text-xs text-muted-foreground whitespace-nowrap">{shortDate(row.appliedOn)}</td>
        <td className="py-2 px-2 text-xs whitespace-nowrap">
          <span className="font-medium text-foreground">{row.channelName}</span>
        </td>
        <td className="py-2 px-2 min-w-[180px] max-w-[320px]">
          <div className="text-sm font-semibold text-foreground truncate">
            {row.company || <span className="text-muted-foreground font-normal">No company</span>}
          </div>
          {row.role && <div className="text-xs text-muted-foreground truncate">{row.role}</div>}
        </td>
        <td className="py-2 px-2 text-xs text-muted-foreground whitespace-nowrap max-w-[140px] truncate">
          {row.resume || "—"}
        </td>
        <td className="py-2 px-2" onClick={(e) => e.stopPropagation()}>
          <select
            value={row.status}
            onChange={(e) => handleStatusChange(row, e.target.value as EntryStatus)}
            aria-label="Status"
            className={cn(
              "rounded-md border px-1.5 py-1 text-[11px] font-bold cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary bg-background",
              STATUS_STYLES[row.status]
            )}
          >
            {ENTRY_STATUSES.map((s) => (
              <option key={s} value={s} className="bg-background text-foreground">
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </td>
        <td className="py-2 px-2 text-xs whitespace-nowrap">
          {row.followUpDue ? (
            <span
              className={cn(
                "font-semibold",
                overdue ? "text-destructive" : dueToday ? "text-amber-500" : "text-muted-foreground"
              )}
            >
              {overdue ? "Overdue " : dueToday ? "Today " : ""}
              {!dueToday && shortDate(row.followUpDue)}
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </td>
        <td className="py-2 pl-2 pr-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-2 justify-end">
            {row.hasJd && <FileText className="h-3.5 w-3.5 text-muted-foreground" aria-label="Has job description" />}
            {row.jobUrl && (
              <a
                href={row.jobUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open job posting"
                className="text-muted-foreground hover:text-primary"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </td>
      </tr>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border/80 gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">Applications</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Every entry you have logged. Search, filter, fix details or clear out test rows.
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer self-start sm:self-auto">
          <input
            type="checkbox"
            checked={Boolean(filters.grouped)}
            onChange={(e) => load({ ...filters, grouped: e.target.checked, page: 1 })}
            className="h-4 w-4 cursor-pointer accent-primary"
          />
          <Layers className="h-4 w-4 text-muted-foreground" />
          Group by company
        </label>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-border bg-card p-3 sm:p-4 shadow-sm space-y-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="Search company, role, contacts or notes"
            className="w-full rounded-md border border-input bg-background py-1.5 pl-8 pr-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Channel"
            value={filters.channelId ?? ""}
            onChange={(e) => setFilter({ channelId: e.target.value ? Number(e.target.value) : undefined })}
            className={selectClass}
          >
            <option value="">All channels</option>
            {data.channelOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.active ? "" : " (inactive)"}
              </option>
            ))}
          </select>

          <select
            aria-label="Status"
            value={filters.status ?? ""}
            onChange={(e) => setFilter({ status: (e.target.value || undefined) as EntryStatus | undefined })}
            className={selectClass}
          >
            <option value="">All statuses</option>
            {ENTRY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>

          <select
            aria-label="Resume"
            value={filters.resume ?? ""}
            onChange={(e) => setFilter({ resume: e.target.value || undefined })}
            className={selectClass}
          >
            <option value="">All resumes</option>
            {data.resumeOptions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
            <option value={NO_RESUME_FILTER}>No resume recorded</option>
          </select>

          <select
            aria-label="Found via"
            value={filters.foundVia ?? ""}
            onChange={(e) => setFilter({ foundVia: e.target.value || undefined })}
            className={selectClass}
          >
            <option value="">Any source</option>
            {data.foundViaOptions.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>From</span>
            <input
              type="date"
              aria-label="From date"
              value={filters.from ?? ""}
              onChange={(e) => setFilter({ from: e.target.value || undefined })}
              className={selectClass}
            />
            <span>to</span>
            <input
              type="date"
              aria-label="To date"
              value={filters.to ?? ""}
              onChange={(e) => setFilter({ to: e.target.value || undefined })}
              className={selectClass}
            />
          </div>

          {hasFilters && (
            <button
              onClick={clearFilters}
              className="flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs font-medium text-destructive-foreground">
          {error}
        </div>
      )}

      {/* Bulk bar */}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2">
          <span className="text-xs font-semibold text-foreground">{selected.size} selected</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSelected(new Set());
                setConfirmDelete(false);
              }}
              className="rounded-md border border-border px-2.5 py-1 text-xs font-semibold hover:bg-secondary transition cursor-pointer"
            >
              Clear selection
            </button>
            <button
              onClick={handleDeleteSelected}
              disabled={isPending}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer disabled:opacity-50",
                confirmDelete
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "border border-red-500/40 text-red-400 hover:bg-red-500/10"
              )}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmDelete ? `Yes, delete ${selected.size} permanently` : `Delete ${selected.size}`}
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div
        className={cn(
          "rounded-xl border border-border bg-card shadow-sm overflow-hidden transition-opacity",
          isPending && "opacity-60"
        )}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className="text-[11px] font-semibold text-muted-foreground bg-secondary/40">
                <th className="py-2 pl-3 pr-1 w-8">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all shown"
                    className="h-4 w-4 cursor-pointer accent-primary"
                  />
                </th>
                <th className="py-2 px-2">Date</th>
                <th className="py-2 px-2">Channel</th>
                <th className="py-2 px-2">Company and role</th>
                <th className="py-2 px-2">Resume</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 px-2">Follow-up</th>
                <th className="py-2 pl-2 pr-3"></th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center">
                    <div className="text-sm font-semibold text-foreground">
                      {hasFilters ? "No entries match these filters" : "Nothing logged yet"}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {hasFilters
                        ? "Clear a filter or widen the date range."
                        : "Log your first application from the Today page and it will appear here."}
                    </div>
                  </td>
                </tr>
              ) : data.grouped ? (
                groups.map((group) => {
                  const isCollapsed =
                    collapsed.has(group.key) || (group.label === "(no company)" && !collapsed.has(`open:${group.key}`));
                  const channelNames = Array.from(new Set(group.rows.map((r) => r.channelName)));
                  return (
                    <Fragment key={group.key}>
                      <tr
                        className="border-t border-border bg-secondary/30 cursor-pointer hover:bg-secondary/50"
                        onClick={() =>
                          setCollapsed((prev) => {
                            const next = new Set(prev);
                            if (group.label === "(no company)") {
                              if (next.has(`open:${group.key}`)) next.delete(`open:${group.key}`);
                              else next.add(`open:${group.key}`);
                            } else if (next.has(group.key)) next.delete(group.key);
                            else next.add(group.key);
                            return next;
                          })
                        }
                      >
                        <td colSpan={8} className="py-2 px-3">
                          <div className="flex items-center gap-2">
                            <ChevronDown
                              className={cn("h-4 w-4 text-muted-foreground transition-transform", isCollapsed && "-rotate-90")}
                            />
                            <span className="text-sm font-bold text-foreground">{group.label}</span>
                            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                              {group.rows.length}
                            </span>
                            <span className="text-xs text-muted-foreground truncate">{channelNames.join(", ")}</span>
                          </div>
                        </td>
                      </tr>
                      {!isCollapsed && group.rows.map(renderRow)}
                    </Fragment>
                  );
                })
              ) : (
                data.rows.map(renderRow)
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 px-3 py-2.5 text-xs text-muted-foreground">
          {data.grouped ? (
            <span>
              {data.truncated
                ? `Showing the first ${data.rows.length} of ${data.total} entries. Narrow the filters to see the rest.`
                : `${data.total} ${data.total === 1 ? "entry" : "entries"} in ${groups.length} ${groups.length === 1 ? "group" : "groups"}`}
            </span>
          ) : (
            <>
              <span>
                {data.total === 0 ? "0 entries" : `Showing ${pageStart} to ${pageEnd} of ${data.total}`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => load({ ...filters, page: Math.max(1, data.page - 1) })}
                  disabled={data.page <= 1 || isPending}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-border hover:bg-secondary transition cursor-pointer disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-semibold text-foreground">
                  Page {data.page} of {totalPages}
                </span>
                <button
                  onClick={() => load({ ...filters, page: Math.min(totalPages, data.page + 1) })}
                  disabled={data.page >= totalPages || isPending}
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-border hover:bg-secondary transition cursor-pointer disabled:opacity-40"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {openId && (
        <ApplicationDrawer
          key={openId}
          entryId={openId}
          resumeOptions={data.resumeOptions}
          foundViaOptions={data.foundViaOptions}
          today={data.today}
          onClose={() => setOpenId(null)}
          onSaved={handleRowSaved}
          onDeleted={handleRowDeleted}
        />
      )}
    </div>
  );
}

