"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, ExternalLink, Loader2, Trash2, X } from "lucide-react";
import {
  deleteApplications,
  getApplicationDetail,
  updateApplication,
  type ApplicationDetail,
  type ApplicationRow,
} from "@/actions/applications";
import { ENTRY_STATUSES, STATUS_LABELS, type EntryStatus } from "@/lib/constants";
import { StatusBadge, shortDate } from "./StatusBadge";

interface Props {
  entryId: string;
  resumeOptions: string[];
  foundViaOptions: string[];
  today: string;
  onClose: () => void;
  onSaved: (row: ApplicationRow) => void;
  onDeleted: (id: string) => void;
}

const inputClass =
  "w-full rounded-md border border-input bg-background py-1.5 px-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary";

const ACTION_LABELS: Record<"followed_up" | "replied" | "dropped", string> = {
  followed_up: "Followed up",
  replied: "Got a reply",
  dropped: "Dropped",
};

interface FormState {
  company: string;
  role: string;
  contact: string;
  jobUrl: string;
  jdText: string;
  notes: string;
  resume: string;
  foundVia: string;
  appliedOn: string;
  status: EntryStatus;
  followUpDue: string;
}

function toForm(detail: ApplicationDetail): FormState {
  return {
    company: detail.company ?? "",
    role: detail.role ?? "",
    contact: detail.contact ?? "",
    jobUrl: detail.jobUrl ?? "",
    jdText: detail.jdText ?? "",
    notes: detail.notes ?? "",
    resume: detail.resume ?? "",
    foundVia: detail.foundVia ?? "",
    appliedOn: detail.appliedOn,
    status: detail.status,
    followUpDue: detail.followUpDue ?? "",
  };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export function ApplicationDrawer({
  entryId,
  resumeOptions,
  foundViaOptions,
  today,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    getApplicationDetail(entryId)
      .then((result) => {
        if (cancelled) return;
        if (!result) {
          setLoadError("This entry no longer exists.");
          return;
        }
        setDetail(result);
        setForm(toForm(result));
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load this entry.");
      });
    return () => {
      cancelled = true;
    };
  }, [entryId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    setSaved(false);
  }

  function handleSave() {
    if (!form) return;
    setSaveError(null);
    startTransition(async () => {
      try {
        const updated = await updateApplication(entryId, {
          company: form.company,
          role: form.role,
          contact: form.contact,
          jobUrl: form.jobUrl,
          jdText: form.jdText,
          notes: form.notes,
          resume: form.resume,
          foundVia: form.foundVia,
          appliedOn: form.appliedOn,
          status: form.status,
          followUpDue: form.status === "applied" && form.followUpDue ? form.followUpDue : null,
        });
        setDetail(updated);
        setForm(toForm(updated));
        setSaved(true);
        onSaved(updated);
      } catch (e) {
        setSaveError(e instanceof Error ? e.message : "Could not save your changes.");
      }
    });
  }

  function handleDelete() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    startTransition(async () => {
      try {
        await deleteApplications([entryId]);
        onDeleted(entryId);
      } catch (e) {
        setSaveError(e instanceof Error ? e.message : "Could not delete this entry.");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Application details">
      <button
        aria-label="Close details"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 cursor-default"
      />

      <aside className="relative flex h-full w-full sm:w-[540px] flex-col border-l border-border bg-background shadow-2xl animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-base font-bold text-foreground">
              {detail ? detail.company || "No company" : "Loading"}
            </div>
            {detail && (
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{detail.channelName}</span>
                <span>Logged {shortDate(detail.appliedOn)}</span>
                <StatusBadge status={detail.status} />
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-secondary transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {loadError && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive-foreground">
              {loadError}
            </div>
          )}

          {!form && !loadError && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading entry
            </div>
          )}

          {form && detail && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Company">
                  <input className={inputClass} value={form.company} onChange={(e) => set("company", e.target.value)} />
                </Field>
                <Field label="Role">
                  <input className={inputClass} value={form.role} onChange={(e) => set("role", e.target.value)} />
                </Field>
              </div>

              <Field label="Contacts (one person per line)">
                <textarea
                  rows={3}
                  className={`${inputClass} resize-y`}
                  value={form.contact}
                  onChange={(e) => set("contact", e.target.value)}
                />
              </Field>

              <div className="space-y-1">
                <span className="text-xs font-semibold text-muted-foreground">Job posting link</span>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    className={inputClass}
                    value={form.jobUrl}
                    onChange={(e) => set("jobUrl", e.target.value)}
                    placeholder="https://"
                    aria-label="Job posting link"
                  />
                  {detail.jobUrl && (
                    <a
                      href={detail.jobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open job posting"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border hover:bg-secondary transition"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
              </div>

              <Field label="Job description">
                <textarea
                  rows={8}
                  className={`${inputClass} resize-y`}
                  value={form.jdText}
                  onChange={(e) => set("jdText", e.target.value)}
                  placeholder="Paste the JD here so you still have it when they reply"
                />
              </Field>

              <Field label="Notes">
                <textarea
                  rows={3}
                  className={`${inputClass} resize-y`}
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Resume">
                  <input
                    list="drawer-resumes"
                    className={inputClass}
                    value={form.resume}
                    onChange={(e) => set("resume", e.target.value)}
                    placeholder="Pick or type a name"
                  />
                  <datalist id="drawer-resumes">
                    {resumeOptions.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </Field>
                <Field label="Found via">
                  <select className={inputClass} value={form.foundVia} onChange={(e) => set("foundVia", e.target.value)}>
                    <option value="">Not tagged</option>
                    {form.foundVia && !foundViaOptions.includes(form.foundVia) && (
                      <option value={form.foundVia}>{form.foundVia}</option>
                    )}
                    {foundViaOptions.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <Field label="Status">
                  <select
                    className={inputClass}
                    value={form.status}
                    onChange={(e) => set("status", e.target.value as EntryStatus)}
                  >
                    {ENTRY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Logged on">
                  <input
                    type="date"
                    className={inputClass}
                    value={form.appliedOn}
                    max={today}
                    onChange={(e) => set("appliedOn", e.target.value)}
                  />
                </Field>
                <Field label="Next follow-up">
                  <input
                    type="date"
                    className={`${inputClass} disabled:opacity-50`}
                    value={form.status === "applied" ? form.followUpDue : ""}
                    disabled={form.status !== "applied"}
                    onChange={(e) => set("followUpDue", e.target.value)}
                  />
                </Field>
              </div>

              {/* Follow-up history */}
              <div className="rounded-lg border border-border bg-card p-3 space-y-2">
                <div className="text-xs font-semibold text-foreground">
                  Follow-up history ({detail.followUpsDone} done)
                </div>
                {detail.followupHistory.length === 0 ? (
                  <div className="text-xs text-muted-foreground">No follow-ups recorded yet.</div>
                ) : (
                  <ul className="space-y-1">
                    {detail.followupHistory.map((h) => (
                      <li key={h.id} className="flex items-center justify-between text-xs">
                        <span className="text-foreground">{ACTION_LABELS[h.action]}</span>
                        <span className="text-muted-foreground">{shortDate(h.doneOn)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {saveError && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs font-medium text-destructive-foreground">
                  {saveError}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {form && detail && (
          <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
            <button
              onClick={handleDelete}
              disabled={isPending}
              className={
                confirmDelete
                  ? "flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer disabled:opacity-50"
                  : "flex items-center gap-1.5 rounded-lg border border-red-500/40 px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-500/10 transition cursor-pointer disabled:opacity-50"
              }
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmDelete ? "Yes, delete permanently" : "Delete"}
            </button>

            <div className="flex items-center gap-3">
              {saved && (
                <span className="flex items-center gap-1 text-xs font-semibold text-emerald-500">
                  <Check className="h-3.5 w-3.5" /> Saved
                </span>
              )}
              <button
                onClick={handleSave}
                disabled={isPending}
                className="flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow hover:bg-primary/90 transition cursor-pointer disabled:opacity-50"
              >
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save changes
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
