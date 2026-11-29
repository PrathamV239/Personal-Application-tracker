// Shared, framework-free constants (safe to import from server and client code).

export const ENTRY_STATUSES = [
  "applied",
  "replied",
  "interview",
  "offer",
  "rejected",
  "ghosted",
  "dropped",
] as const;

export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export const STATUS_LABELS: Record<EntryStatus, string> = {
  applied: "Applied",
  replied: "Replied",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  ghosted: "Ghosted",
  dropped: "Dropped",
};

export const SAVED_SEARCH_KINDS = [
  "google",
  "linkedin_jobs",
  "linkedin_hashtag",
  "url",
] as const;

export type SavedSearchKind = (typeof SAVED_SEARCH_KINDS)[number];

export const SAVED_SEARCH_KIND_LABELS: Record<SavedSearchKind, string> = {
  google: "Google search",
  linkedin_jobs: "LinkedIn jobs search",
  linkedin_hashtag: "LinkedIn hashtag",
  url: "Link (Reddit or any page)",
};

// Minimum number of applications before a reply rate is shown as a percentage.
export const MIN_SAMPLE_FOR_RATE = 10;

// Sentinel used by the Applications filter for "no resume recorded".
export const NO_RESUME_FILTER = "__none__";
