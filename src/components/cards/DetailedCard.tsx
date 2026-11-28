"use client";

import { useState, useEffect, useRef, useTransition } from "react";
import { Channel } from "@/db/schema";
import { checkDuplicateCompany } from "@/actions/entries";
import { ResumeSelect } from "../ResumeSelect";
import { ToastEntry } from "../UndoToast";
import {
  Mail,
  MessageSquare,
  Linkedin,
  Globe,
  AlertCircle,
  Send,
  Loader2,
  BellRing,
} from "lucide-react";

interface DuplicateMatch {
  id: string;
  company: string | null;
  role: string | null;
  appliedOn: string;
  status: string;
  channelName: string;
  channelCard: string;
}

interface DetailedCardProps {
  cardName: string;
  channel: Channel;
  count: number;
  resumes: string[];
  foundViaOptions: string[];
  onSubmit: (formData: {
    channelId: number;
    company: string;
    role?: string;
    contact?: string;
    jobUrl?: string;
    jdText?: string;
    resume?: string;
    foundVia?: string;
    notes?: string;
    remindFollowup?: boolean;
  }) => Promise<ToastEntry | void>;
}

export function DetailedCard({
  cardName,
  channel,
  count,
  resumes,
  foundViaOptions,
  onSubmit,
}: DetailedCardProps) {
  // Form state
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [contact, setContact] = useState("");
  const [jobUrl, setJobUrl] = useState("");
  const [jdText, setJdText] = useState("");
  const [notes, setNotes] = useState("");
  const [remindFollowup, setRemindFollowup] = useState(false);
  const userManuallyToggledFollowup = useRef(false);

  // Sticky dropdowns per card
  const [selectedResume, setSelectedResume] = useState<string>("");
  const [selectedFoundVia, setSelectedFoundVia] = useState<string>("");

  // Duplicate checks
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);

  const [isPending, startTransition] = useTransition();
  const companyInputRef = useRef<HTMLInputElement>(null);

  const storageKey = `sticky_defaults_${cardName}`;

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
    } catch { }
  }, [storageKey, resumes, foundViaOptions]);

  function updateResume(val: string) {
    setSelectedResume(val);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      localStorage.setItem(storageKey, JSON.stringify({ ...saved, resume: val }));
    } catch { }
  }

  function updateFoundVia(val: string) {
    setSelectedFoundVia(val);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      localStorage.setItem(storageKey, JSON.stringify({ ...saved, foundVia: val }));
    } catch { }
  }

  // Handle contact change: auto-tick "Remind me to follow up" when Contacts is non-empty
  function handleContactChange(val: string) {
    setContact(val);
    const hasContact = val.trim().length > 0;
    if (!userManuallyToggledFollowup.current) {
      setRemindFollowup(hasContact);
    }
  }

  // Handle company change with debounced duplicate check
  function handleCompanyChange(val: string) {
    setCompany(val);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    const trimmed = val.trim();
    if (trimmed.length < 2) {
      setDuplicates([]);
      setCheckingDuplicates(false);
      return;
    }

    setCheckingDuplicates(true);
    debounceTimer.current = setTimeout(async () => {
      try {
        const matches = await checkDuplicateCompany(trimmed);
        setDuplicates(matches);
      } catch {
        setDuplicates([]);
      } finally {
        setCheckingDuplicates(false);
      }
    }, 300);
  }

  // Form submission: keep open and refocus company input
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!company.trim() || isPending) return;

    startTransition(async () => {
      await onSubmit({
        channelId: channel.id,
        company: company.trim(),
        role: role.trim() || undefined,
        contact: contact.trim() || undefined,
        jobUrl: jobUrl.trim() || undefined,
        jdText: jdText.trim() || undefined,
        resume: selectedResume.trim() || undefined,
        foundVia: channel.showFoundVia ? selectedFoundVia.trim() || undefined : undefined,
        notes: notes.trim() || undefined,
        remindFollowup: channel.hasFollowup || remindFollowup,
      });

      // Clear dynamic inputs, keep sticky resume and foundVia
      setCompany("");
      setRole("");
      setContact("");
      setJobUrl("");
      setJdText("");
      setNotes("");
      setDuplicates([]);
      setRemindFollowup(false);
      userManuallyToggledFollowup.current = false;

      // Refocus first field for instant continuous logging
      setTimeout(() => {
        companyInputRef.current?.focus();
      }, 50);
    });
  }

  function getCardIcon() {
    switch (cardName) {
      case "Cold email":
        return <Mail className="h-4 w-4" />;
      case "Cold DM":
        return <MessageSquare className="h-4 w-4" />;
      case "LinkedIn":
        return <Linkedin className="h-4 w-4" />;
      case "Career page":
      default:
        return <Globe className="h-4 w-4" />;
    }
  }

  const supportsOptionalFollowup =
    cardName === "LinkedIn" || cardName === "Career page";

  return (
    <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 sm:p-5 shadow-sm hover:border-border/90 transition">
      <div>
        {/* Card Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-md bg-primary/10 text-primary">
              {getCardIcon()}
            </div>
            <h3 className="text-sm sm:text-base font-bold tracking-tight">
              {cardName}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-foreground">
              <span>{count}</span>
              <span className="text-[10px] text-muted-foreground font-normal">today</span>
            </span>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-3.5 space-y-3">
          {/* Career page: Posting URL & JD text ALWAYS visible per spec */}
          {channel.showJd && (
            <div className="space-y-2.5 rounded-lg bg-secondary/20 p-2.5 border border-border/60">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                  Posting URL
                </label>
                <input
                  type="url"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  placeholder="https://company.careers/job/..."
                  className="w-full rounded-md border border-input bg-background py-1.5 px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                  Job Description Text
                </label>
                <textarea
                  rows={2}
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Paste JD text here so you have it when they reply..."
                  className="w-full rounded-md border border-input bg-background p-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-y"
                />
              </div>
            </div>
          )}

          {/* Company Name */}
          <div>
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              Company <span className="text-destructive">*</span>
            </label>
            <input
              ref={companyInputRef}
              type="text"
              value={company}
              onChange={(e) => handleCompanyChange(e.target.value)}
              placeholder="e.g. Stripe, Razorpay, Swiggy"
              required
              className="w-full rounded-md border border-input bg-background py-1.5 px-2.5 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Duplicate warning (non-blocking) */}
          {duplicates.length > 0 && (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-2 text-xs text-amber-500 animate-in fade-in duration-150">
              <div className="flex items-center gap-1.5 font-semibold text-[11px] mb-1">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Previously logged ({duplicates.length} touches in last 90 days):</span>
              </div>
              <ul className="space-y-0.5 text-[11px] text-foreground/80 pl-4 list-disc">
                {duplicates.map((dup) => (
                  <li key={dup.id}>
                    <span className="font-medium text-foreground">{dup.channelName}</span> on{" "}
                    {dup.appliedOn}
                    {dup.role ? ` (${dup.role})` : ""} - status: {dup.status}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Role (if required by channel) */}
            {
              channel.needsRole && (
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                    Role / Title
                  </label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. Software Engineer, Backend Dev"
                    className="w-full rounded-md border border-input bg-background py-1.5 px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              )
            }

            {/* Contacts: Multi-line box (one person per line: name, email or profile link) */ }
          {channel.showContact && (
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                Contacts{" "}
                <span className="text-[10px] text-muted-foreground font-normal">
                  (one per line: name, email or profile link)
                </span>
              </label>
              <textarea
                rows={cardName === "LinkedIn" ? 3 : 2}
                value={contact}
                onChange={(e) => handleContactChange(e.target.value)}
                placeholder="John Doe, recruiter@co.com&#10;Jane Smith, linkedin.com/in/jane"
                className="w-full rounded-md border border-input bg-background p-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-y"
              />
            </div>
          )}

            {/* "Remind me to follow up" checkbox for LinkedIn apply and Career page */}
            {supportsOptionalFollowup && (
              <div className="flex items-center gap-2 pt-0.5">
                <input
                  id={`followup-${channel.id}`}
                  type="checkbox"
                  checked={remindFollowup}
                  onChange={(e) => {
                    userManuallyToggledFollowup.current = true;
                    setRemindFollowup(e.target.checked);
                  }}
                  className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer"
                />
                <label
                  htmlFor={`followup-${channel.id}`}
                  className="flex items-center gap-1.5 text-xs font-medium text-foreground cursor-pointer"
                >
                  <BellRing className="h-3 w-3 text-primary" />
                  <span>Remind me to follow up (in 3 days)</span>
                </label>
              </div>
            )}

            {/* Resume and Found via (only when channel.showFoundVia is true) */}
            <div
              className={`grid gap-2 text-xs ${channel.showFoundVia ? "grid-cols-2" : "grid-cols-1"
                }`}
            >
              <div>
                <label className="text-[10px] font-medium text-muted-foreground block mb-1">
                  Resume Used
                </label>
                  <ResumeSelect
                value={selectedResume}
                onChange={updateResume}
                options={resumes}
              />
              </div>

              {channel.showFoundVia && (
                <div>
                  <label className="text-[10px] font-medium text-muted-foreground block mb-1">
                    Found Via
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
              )}
            </div>

                {/* Extra Notes */}
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                    Extra notes (optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Referred by alum, mentioned recent talk"
                    className="w-full rounded-md border border-input bg-background py-1.5 px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

            {/* Submit button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isPending || !company.trim()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary py-2.5 px-4 text-xs sm:text-sm font-bold text-primary-foreground shadow hover:bg-primary/90 active:scale-[0.98] transition cursor-pointer disabled:opacity-50"
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Logging...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Log {channel.name} (Enter)</span>
                  </>
                )}
              </button>
            </div>
        </form>
      </div>
    </div>
  );
}
