# Job Application Tracker: Context

Read this first, then read `SPEC.md`. This file explains what the app is for, how the owner actually works, and why each design decision was made. If the spec is silent on something, use this file to decide.

## 1. What this is

A personal web app for one user, deployed on Vercel. It logs every job application and outreach the owner makes each day, reminds them of follow-ups, runs a nightly routine checklist, and shows which channels, resumes and sources lead to replies.

- Single user. No scalability or multi-tenant concerns.
- Daily volume is high (roughly 15 to 30+ entries a day), so speed of logging matters more than data completeness. If logging takes more than a few seconds, the owner will stop using it.
- Timezone is IST (Asia/Kolkata). All "today" logic must use IST, not UTC (Vercel servers run on UTC).

## 2. Core decisions and the reasoning behind them

1. **One entry = one row; totals are computed.** Never store a daily total. Only per-entry rows can answer "which channel is actually getting me replies?".
2. **Main page is one card per channel.** Each card has its own counter and its own mini-form with only the fields that channel needs. There is no generic "add application" form.
3. **Two entry modes.** "Tap" channels (easy apply, job boards) are a single +1 button that creates a lightweight row; typing a company name each time would kill the habit. "Detailed" channels (cold email, cold DM, LinkedIn, career page) have a short inline form.
4. **Follow-ups are derived, not a channel.** They are generated from cold emails, cold DMs and LinkedIn referral asks. A separate follow-up counter would mean double entry. The app shows a "Due today" panel and tracks "follow-ups done today" as a stat.
5. **Referral asks are not applications.** They are counted separately from LinkedIn applies so daily totals and response rates are not muddied. They do get follow-up reminders.
6. **Telegram and WhatsApp are discovery sources, not apply channels.** Jobs seen there are only early notifications; each one is eventually applied to through a job board or a cold email, and gets logged under that channel. So Telegram/WhatsApp appear only as nightly checklist reminders plus an optional "found via" tag on entries.
7. **"Found via" is a sticky optional dropdown** (Telegram, WhatsApp, LinkedIn search, Google search, Reddit, and so on). It remembers the last choice. This is how the dashboard later shows which discovery source leads to replies.
8. **Everything configurable is data, not code:** channels, job-board sub-channels, checklist items, saved searches, follow-up rules, daily target, resume names, found-via options. The owner edits them in a Settings page.
9. **Store the JD text, not just the link.** Postings disappear, and the saved JD is needed for interview prep. Optional field, collapsed by default.
10. **Saved searches** (boolean strings, LinkedIn hashtags, Reddit pages) live in the app, attached to checklist items, each with Open and Copy buttons.
11. **Auth is one shared password** from an env var. The app is public on the internet and holds job-search data, so it needs a lock, but nothing more.

## 3. How the owner works (domain facts)

**Channels**

| Channel | Meaning |
|---|---|
| Cold email | Emails a company or person directly about an opening. Needs follow-ups. |
| Cold DM | Direct message to a person or recruiter. Needs follow-ups. |
| Easy apply | The job page has no contact to reach. The owner applies and leaves. Tap-only. |
| LinkedIn apply | The owner finds the opening on LinkedIn Jobs, applies, then looks for leads to email or DM about it. The email or DM is logged separately as a cold email or cold DM. |
| LinkedIn referral ask | A request for a referral made on LinkedIn only. Counted separately from applications. Needs follow-ups. |
| Company career page | Applies directly on the company's own site. Records company, role, JD and resume. |
| Job boards | Instahyre, Naukri, Unstop, Indeed, WorkIndia, Foundit, Shine, Placement India, Jobhai. Tap-only, one sub-counter each. |

Because one company can get several touches (a LinkedIn apply, then a DM, then a cold email), every entry has a `company` field, and the app should make it easy to see all entries for one company.

**Resumes.** The owner has three resumes: "Java resume", "MERN resume", "Python resume". Entries record which one was used. The dropdown remembers the last choice per card. The names are editable in settings.

**Nightly checklist (before bed).** Editable routines that reset daily:
- Applied to all jobs from Telegram
- Applied to all jobs from WhatsApp
- LinkedIn search done (hashtags and boolean)
- Google boolean search done
- Reddit jobs checked

Example saved Google search the owner uses: `site:jobs.lever.co "associate software engineer" (Bangalore OR India)`. The owner will add more saved searches in the UI.

## 4. Agreed in the design discussion

- Per-channel counters on the main page, with resume used logged per entry.
- Daily follow-up reminders for cold emails and cold DMs sent about 3 days ago.
- A Job Boards section with sub-counters.
- Editable nightly checklist with a streak per item.
- Saved searches with one-click Open and Copy.
- Daily target and streak on the main page.

## 5. Assumptions chosen by the designer (change if wrong)

- Follow-up cadence: first follow-up 3 days after sending, a second 4 days after the first, then stop (max 2). Configurable per channel.
- Default daily target: 25 entries.
- Duplicate warning looks back 90 days by company name.
- Statuses: applied, replied, interview, offer, rejected, ghosted, dropped.
- Optional morning email reminder is v2, not v1.

## 6. Out of scope for v1

Gmail parsing, browser extension or bookmarklet, PWA install, multi-user support, CSV import. CSV export is in v1 as a backup.

