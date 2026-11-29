"use client";

import { useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Download,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  createChecklistItem,
  createJobBoard,
  createSavedSearch,
  deleteChecklistItem,
  deleteSavedSearch,
  getSettingsData,
  moveChannel,
  moveChecklistItem,
  saveGeneralSettings,
  updateChannel,
  updateChecklistItem,
  updateSavedSearch,
  type SettingsChecklistItem,
  type SettingsPageData,
} from "@/actions/settings";
import type { Channel } from "@/db/schema";
import {
  SAVED_SEARCH_KINDS,
  SAVED_SEARCH_KIND_LABELS,
  type SavedSearchKind,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

type TabId = "general" | "channels" | "checklist" | "data";

const TABS: { id: TabId; label: string }[] = [
  { id: "general", label: "General" },
  { id: "channels", label: "Channels" },
  { id: "checklist", label: "Nightly routine" },
  { id: "data", label: "Your data" },
];

const inputClass =
  "w-full rounded-md border border-input bg-background py-1.5 px-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary";
const smallInputClass =
  "rounded-md border border-input bg-background py-1 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary";
const primaryButton =
  "flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground shadow hover:bg-primary/90 transition cursor-pointer disabled:opacity-50";
const ghostButton =
  "flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-secondary transition cursor-pointer disabled:opacity-50";
const iconButton =
  "flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-secondary transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed";

function errorText(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

function Notice({ error, saved }: { error: string | null; saved?: boolean }) {
  if (error) {
    return (
      <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs font-medium text-destructive-foreground">
        {error}
      </div>
    );
  }
  if (saved) {
    return (
      <span className="flex items-center gap-1 text-xs font-semibold text-emerald-500">
        <Check className="h-3.5 w-3.5" /> Saved
      </span>
    );
  }
  return null;
}

/* --------------------------------- General -------------------------------- */

function GeneralTab({ data, onSaved }: { data: SettingsPageData["general"]; onSaved: () => Promise<void> }) {
  const [target, setTarget] = useState(String(data.dailyTarget));
  const [lookback, setLookback] = useState(String(data.duplicateLookbackDays));
  const [resumes, setResumes] = useState(data.resumes.join("\n"));
  const [foundVia, setFoundVia] = useState(data.foundViaOptions.join("\n"));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      try {
        await saveGeneralSettings({
          dailyTarget: Number(target),
          duplicateLookbackDays: Number(lookback),
          resumes: resumes.split("\n"),
          foundViaOptions: foundVia.split("\n"),
        });
        await onSaved();
        setSaved(true);
      } catch (e) {
        setError(errorText(e, "Could not save settings."));
      }
    });
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-foreground">Daily target</span>
          <input
            type="number"
            min={1}
            max={500}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className={inputClass}
          />
          <span className="block text-[11px] text-muted-foreground">
            Applications per day. Drives the progress bar, streak and calendar highlights.
          </span>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-foreground">Duplicate check window (days)</span>
          <input
            type="number"
            min={1}
            max={730}
            value={lookback}
            onChange={(e) => setLookback(e.target.value)}
            className={inputClass}
          />
          <span className="block text-[11px] text-muted-foreground">
            How far back to look when warning about a company you already contacted.
          </span>
        </label>
      </div>

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-foreground">Resume names</span>
        <textarea
          rows={5}
          value={resumes}
          onChange={(e) => setResumes(e.target.value)}
          className={`${inputClass} resize-y`}
        />
        <span className="block text-[11px] text-muted-foreground">
          One per line. These fill the resume dropdowns. Custom names you type with Other also appear there automatically.
        </span>
      </label>

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-foreground">Found via options</span>
        <textarea
          rows={7}
          value={foundVia}
          onChange={(e) => setFoundVia(e.target.value)}
          className={`${inputClass} resize-y`}
        />
        <span className="block text-[11px] text-muted-foreground">
          One per line. Where you first spotted the job, for example Telegram or a LinkedIn search.
        </span>
      </label>

      <div className="flex items-center gap-3">
        <button onClick={handleSave} disabled={isPending} className={primaryButton}>
          {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Save changes
        </button>
        <Notice error={null} saved={saved} />
      </div>
      <Notice error={error} />
    </div>
  );
}

/* --------------------------------- Channels -------------------------------- */

function ChannelRow({
  channel,
  isFirst,
  isLast,
  onChanged,
  setPageError,
}: {
  channel: Channel;
  isFirst: boolean;
  isLast: boolean;
  onChanged: () => Promise<void>;
  setPageError: (message: string | null) => void;
}) {
  const [name, setName] = useState(channel.name);
  const [active, setActive] = useState(channel.active);
  const [hasFollowup, setHasFollowup] = useState(channel.hasFollowup);
  const [first, setFirst] = useState(String(channel.followupFirstDays));
  const [gap, setGap] = useState(String(channel.followupGapDays));
  const [max, setMax] = useState(String(channel.followupMax));
  const [showFoundVia, setShowFoundVia] = useState(channel.showFoundVia);
  const [counts, setCounts] = useState(channel.countsAsApplication);
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const dirty =
    name !== channel.name ||
    active !== channel.active ||
    hasFollowup !== channel.hasFollowup ||
    first !== String(channel.followupFirstDays) ||
    gap !== String(channel.followupGapDays) ||
    max !== String(channel.followupMax) ||
    showFoundVia !== channel.showFoundVia ||
    counts !== channel.countsAsApplication;

  const isBoard = channel.card === "Job boards";

  function save() {
    setPageError(null);
    startTransition(async () => {
      try {
        await updateChannel(channel.id, {
          name,
          active,
          hasFollowup,
          followupFirstDays: Number(first),
          followupGapDays: Number(gap),
          followupMax: Number(max),
          showFoundVia,
          countsAsApplication: counts,
        });
        await onChanged();
      } catch (e) {
        setPageError(errorText(e, "Could not save this channel."));
      }
    });
  }

  function move(direction: "up" | "down") {
    setPageError(null);
    startTransition(async () => {
      try {
        await moveChannel(channel.id, direction);
        await onChanged();
      } catch (e) {
        setPageError(errorText(e, "Could not reorder."));
      }
    });
  }

  return (
    <div className={cn("rounded-lg border border-border bg-background", !active && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-2 p-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Channel name"
          className={`${smallInputClass} flex-1 min-w-[140px] text-sm font-semibold`}
        />
        <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 cursor-pointer accent-primary"
          />
          Show on Today
        </label>
        <div className="flex items-center gap-1">
          <button onClick={() => move("up")} disabled={isFirst || isPending} aria-label="Move up" className={iconButton}>
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => move("down")} disabled={isLast || isPending} aria-label="Move down" className={iconButton}>
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          {!isBoard && (
            <button
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className={`${iconButton} w-auto px-2 gap-1 text-xs font-semibold`}
            >
              Options
              <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
            </button>
          )}
          {dirty && (
            <button onClick={save} disabled={isPending} className={primaryButton}>
              {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save
            </button>
          )}
        </div>
      </div>

      {open && !isBoard && (
        <div className="border-t border-border/60 p-3 space-y-3">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <label className="flex items-center gap-1.5 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={counts}
                onChange={(e) => setCounts(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-primary"
              />
              Counts toward the daily total
            </label>
            <label className="flex items-center gap-1.5 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={showFoundVia}
                onChange={(e) => setShowFoundVia(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-primary"
              />
              Ask where I found the job
            </label>
            <label className="flex items-center gap-1.5 text-xs text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={hasFollowup}
                onChange={(e) => setHasFollowup(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-primary"
              />
              Remind me to follow up
            </label>
          </div>

          {hasFollowup && (
            <div className="grid grid-cols-3 gap-3 max-w-md">
              <label className="space-y-1 block">
                <span className="text-[11px] text-muted-foreground">First reminder after (days)</span>
                <input type="number" min={1} max={60} value={first} onChange={(e) => setFirst(e.target.value)} className={`${smallInputClass} w-full`} />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] text-muted-foreground">Then every (days)</span>
                <input type="number" min={1} max={60} value={gap} onChange={(e) => setGap(e.target.value)} className={`${smallInputClass} w-full`} />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] text-muted-foreground">Max follow-ups</span>
                <input type="number" min={1} max={10} value={max} onChange={(e) => setMax(e.target.value)} className={`${smallInputClass} w-full`} />
              </label>
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">
            Changes apply to new entries. Reminders already scheduled keep their dates.
          </p>
        </div>
      )}
    </div>
  );
}

function ChannelsTab({ channels, onChanged }: { channels: Channel[]; onChanged: () => Promise<void> }) {
  const [newBoard, setNewBoard] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const cards: { card: string; items: Channel[] }[] = [];
  for (const ch of channels) {
    const existing = cards.find((c) => c.card === ch.card);
    if (existing) existing.items.push(ch);
    else cards.push({ card: ch.card, items: [ch] });
  }

  function addBoard() {
    setError(null);
    startTransition(async () => {
      try {
        await createJobBoard(newBoard);
        setNewBoard("");
        await onChanged();
      } catch (e) {
        setError(errorText(e, "Could not add the board."));
      }
    });
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Notice error={error} />
      {cards.map(({ card, items }) => (
        <section key={card} className="space-y-2">
          <h3 className="text-sm font-bold text-foreground">{card}</h3>
          <div className="space-y-2">
            {items.map((ch, i) => (
              <ChannelRow
                key={`${ch.id}-${ch.name}-${ch.active}-${ch.hasFollowup}-${ch.followupFirstDays}-${ch.followupGapDays}-${ch.followupMax}-${ch.showFoundVia}-${ch.countsAsApplication}`}
                channel={ch}
                isFirst={i === 0}
                isLast={i === items.length - 1}
                onChanged={onChanged}
                setPageError={setError}
              />
            ))}
          </div>

          {card === "Job boards" && (
            <div className="flex items-center gap-2 pt-1">
              <input
                value={newBoard}
                onChange={(e) => setNewBoard(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newBoard.trim()) addBoard();
                }}
                placeholder="Add a job board, for example Apna"
                className={`${inputClass} max-w-xs`}
              />
              <button onClick={addBoard} disabled={isPending || !newBoard.trim()} className={primaryButton}>
                <Plus className="h-3.5 w-3.5" /> Add board
              </button>
            </div>
          )}
        </section>
      ))}
      <p className="text-xs text-muted-foreground">
        Channels cannot be deleted because past entries belong to them. Turn off Show on Today to hide one.
      </p>
    </div>
  );
}

/* ------------------------------ Nightly routine ----------------------------- */

function SearchRow({
  search,
  onChanged,
  setPageError,
}: {
  search: SettingsChecklistItem["searches"][number];
  onChanged: () => Promise<void>;
  setPageError: (message: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(search.label);
  const [kind, setKind] = useState<SavedSearchKind>(search.kind);
  const [text, setText] = useState(search.text);
  const [isPending, startTransition] = useTransition();

  function save() {
    setPageError(null);
    startTransition(async () => {
      try {
        await updateSavedSearch(search.id, { label, kind, text });
        setEditing(false);
        await onChanged();
      } catch (e) {
        setPageError(errorText(e, "Could not save this search."));
      }
    });
  }

  function remove() {
    setPageError(null);
    startTransition(async () => {
      try {
        await deleteSavedSearch(search.id);
        await onChanged();
      } catch (e) {
        setPageError(errorText(e, "Could not delete this search."));
      }
    });
  }

  if (!editing) {
    return (
      <div className="flex items-start justify-between gap-2 rounded-md bg-secondary/40 px-2.5 py-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-foreground">
            {search.label}
            <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {SAVED_SEARCH_KIND_LABELS[search.kind]}
            </span>
          </div>
          <div className="mt-0.5 break-all font-mono text-[11px] text-muted-foreground">{search.text}</div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button onClick={() => setEditing(true)} aria-label="Edit search" className={iconButton}>
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button onClick={remove} disabled={isPending} aria-label="Delete search" className={`${iconButton} hover:text-red-400`}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-md border border-primary/40 bg-secondary/30 p-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label" className={inputClass} />
        <select value={kind} onChange={(e) => setKind(e.target.value as SavedSearchKind)} className={inputClass}>
          {SAVED_SEARCH_KINDS.map((k) => (
            <option key={k} value={k}>
              {SAVED_SEARCH_KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </div>
      <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} className={`${inputClass} font-mono text-xs resize-y`} />
      <div className="flex items-center gap-2">
        <button onClick={save} disabled={isPending} className={primaryButton}>
          Save search
        </button>
        <button onClick={() => setEditing(false)} className={ghostButton}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function AddSearchForm({
  itemId,
  onChanged,
  setPageError,
}: {
  itemId: number;
  onChanged: () => Promise<void>;
  setPageError: (message: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<SavedSearchKind>("google");
  const [text, setText] = useState("");
  const [isPending, startTransition] = useTransition();

  const placeholder: Record<SavedSearchKind, string> = {
    google: 'site:jobs.lever.co "software engineer" (Bangalore OR India)',
    linkedin_jobs: '"software engineer" AND (Bangalore OR Remote)',
    linkedin_hashtag: "hiring",
    url: "https://www.reddit.com/r/developersIndia/",
  };

  function add() {
    setPageError(null);
    startTransition(async () => {
      try {
        await createSavedSearch(itemId, { label, kind, text });
        setLabel("");
        setText("");
        setOpen(false);
        await onChanged();
      } catch (e) {
        setPageError(errorText(e, "Could not add the search."));
      }
    });
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className={`${ghostButton} self-start`}>
        <Plus className="h-3.5 w-3.5" /> Add a saved search
      </button>
    );
  }

  return (
    <div className="space-y-2 rounded-md border border-border bg-secondary/30 p-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label, for example Lever SWE India" className={inputClass} />
        <select value={kind} onChange={(e) => setKind(e.target.value as SavedSearchKind)} className={inputClass}>
          {SAVED_SEARCH_KINDS.map((k) => (
            <option key={k} value={k}>
              {SAVED_SEARCH_KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </div>
      <textarea
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder[kind]}
        className={`${inputClass} font-mono text-xs resize-y`}
      />
      <div className="flex items-center gap-2">
        <button onClick={add} disabled={isPending || !label.trim() || !text.trim()} className={primaryButton}>
          {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Add search
        </button>
        <button onClick={() => setOpen(false)} className={ghostButton}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function ChecklistItemCard({
  item,
  isFirst,
  isLast,
  onChanged,
  setPageError,
}: {
  item: SettingsChecklistItem;
  isFirst: boolean;
  isLast: boolean;
  onChanged: () => Promise<void>;
  setPageError: (message: string | null) => void;
}) {
  const [name, setName] = useState(item.name);
  const [note, setNote] = useState(item.note ?? "");
  const [active, setActive] = useState(item.active);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  const dirty = name !== item.name || note !== (item.note ?? "") || active !== item.active;

  function run(task: () => Promise<unknown>, fallback: string) {
    setPageError(null);
    startTransition(async () => {
      try {
        await task();
        await onChanged();
      } catch (e) {
        setPageError(errorText(e, fallback));
      }
    });
  }

  return (
    <div className={cn("rounded-lg border border-border bg-background p-3 space-y-3", !active && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Routine name" className={`${inputClass} flex-1 min-w-[200px] font-semibold`} />
        <label className="flex items-center gap-1.5 text-xs font-semibold text-foreground cursor-pointer">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 cursor-pointer accent-primary" />
          Show on Today
        </label>
        <div className="flex items-center gap-1">
          <button onClick={() => run(() => moveChecklistItem(item.id, "up"), "Could not reorder.")} disabled={isFirst || isPending} aria-label="Move up" className={iconButton}>
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => run(() => moveChecklistItem(item.id, "down"), "Could not reorder.")} disabled={isLast || isPending} aria-label="Move down" className={iconButton}>
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" aria-label="Note" className={inputClass} />

      <div className="flex flex-wrap items-center gap-2">
        {dirty && (
          <button
            onClick={() => run(() => updateChecklistItem(item.id, { name, note, active }), "Could not save this routine.")}
            disabled={isPending}
            className={primaryButton}
          >
            Save routine
          </button>
        )}
        <button
          onClick={() => {
            if (!confirmDelete) {
              setConfirmDelete(true);
              return;
            }
            run(() => deleteChecklistItem(item.id), "Could not delete this routine.");
          }}
          disabled={isPending}
          className={
            confirmDelete
              ? "flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
              : `${ghostButton} text-red-400`
          }
        >
          <Trash2 className="h-3.5 w-3.5" />
          {confirmDelete ? "Yes, delete it and its history" : "Delete"}
        </button>
        {confirmDelete && (
          <button onClick={() => setConfirmDelete(false)} className={ghostButton}>
            <X className="h-3.5 w-3.5" /> Keep
          </button>
        )}
      </div>

      <div className="space-y-2 border-t border-border/60 pt-3">
        <div className="text-xs font-semibold text-foreground">Saved searches</div>
        {item.searches.length === 0 && (
          <div className="text-xs text-muted-foreground">
            None yet. Saved searches get Open and Copy buttons next to this routine on the Today page.
          </div>
        )}
        {item.searches.map((s) => (
          <SearchRow key={`${s.id}-${s.label}-${s.kind}-${s.text}`} search={s} onChanged={onChanged} setPageError={setPageError} />
        ))}
        <AddSearchForm itemId={item.id} onChanged={onChanged} setPageError={setPageError} />
      </div>
    </div>
  );
}

function ChecklistTab({ items, onChanged }: { items: SettingsChecklistItem[]; onChanged: () => Promise<void> }) {
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function add() {
    setError(null);
    startTransition(async () => {
      try {
        await createChecklistItem({ name: newName });
        setNewName("");
        await onChanged();
      } catch (e) {
        setError(errorText(e, "Could not add the routine."));
      }
    });
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <Notice error={error} />
      {items.map((item, i) => (
        <ChecklistItemCard
          key={`${item.id}-${item.name}-${item.note}-${item.active}`}
          item={item}
          isFirst={i === 0}
          isLast={i === items.length - 1}
          onChanged={onChanged}
          setPageError={setError}
        />
      ))}
      {items.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No routines yet. Add the things you want to check off before bed.
        </div>
      )}
      <div className="flex items-center gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && newName.trim()) add();
          }}
          placeholder="New routine, for example Checked Instahyre alerts"
          className={`${inputClass} max-w-md`}
        />
        <button onClick={add} disabled={isPending || !newName.trim()} className={primaryButton}>
          <Plus className="h-3.5 w-3.5" /> Add routine
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------- Data ---------------------------------- */

function DataTab() {
  return (
    <div className="space-y-5 max-w-2xl">
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-foreground">Download a backup</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            CSV files open in Excel or Google Sheets. Entries include the job description text.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export?type=entries" download className={ghostButton}>
            <Download className="h-3.5 w-3.5" /> All entries (CSV)
          </a>
          <a href="/api/export?type=followups" download className={ghostButton}>
            <Download className="h-3.5 w-3.5" /> Follow-up history (CSV)
          </a>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-bold text-foreground">Clearing test entries</h3>
        <p className="text-xs text-muted-foreground mt-1">
          Open Applications, tick the rows you want gone and choose Delete. Deleting an entry also removes its
          follow-up history.
        </p>
      </section>
    </div>
  );
}

/* ---------------------------------- Page ---------------------------------- */

export function SettingsPageClient({ initialData }: { initialData: SettingsPageData }) {
  const [data, setData] = useState<SettingsPageData>(initialData);
  const [tab, setTab] = useState<TabId>("general");
  const [version, setVersion] = useState(0);

  async function refresh() {
    const fresh = await getSettingsData();
    setData(fresh);
    setVersion((v) => v + 1);
  }

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-border/80">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">Settings</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Targets, channels, your nightly routine and backups.
        </p>
      </div>

      <div className="flex gap-1 border-b border-border overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "pb-2.5 px-3 text-sm font-semibold border-b-2 whitespace-nowrap transition cursor-pointer",
              tab === t.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "general" && <GeneralTab key={version} data={data.general} onSaved={refresh} />}
      {tab === "channels" && <ChannelsTab channels={data.channels} onChanged={refresh} />}
      {tab === "checklist" && <ChecklistTab items={data.checklist} onChanged={refresh} />}
      {tab === "data" && <DataTab />}
    </div>
  );
}
