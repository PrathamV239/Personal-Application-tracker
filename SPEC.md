# Job Application Tracker: Build Spec

Read `CONTEXT.md` first. This spec defines what to build. Build in the milestones in section 9, and stop after each one so the owner can review.

## 1. Stack

- Next.js (App Router) with TypeScript, Tailwind, shadcn/ui, Recharts
- Postgres on Neon, using `@neondatabase/serverless` with Drizzle ORM and drizzle-kit migrations
- Server actions for mutations; route handlers only where needed (login, cron)
- Deploy target: Vercel (serverless; no local files or SQLite)
- Auth: single password (see section 7)

Env vars: `DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET`. Optional for v2: `CRON_SECRET`, `RESEND_API_KEY`, `NOTIFY_EMAIL`.

## 2. Time handling

- Define `todayIST()` returning `YYYY-MM-DD` for Asia/Kolkata (use `Intl.DateTimeFormat` with `timeZone: 'Asia/Kolkata'`).
- `entries.applied_on` is a plain `date` set from `todayIST()` on insert (the entry form can override it for backfilling). Never derive "today" from UTC.
- All daily counts, streaks, the checklist reset and follow-up due logic use IST dates.

## 3. Data model (Postgres)

```sql
create table channels (
  id serial primary key,
  card text not null,                         -- main-page card this channel belongs to
  name text not null,
  key text unique not null,
  mode text not null check (mode in ('tap','detailed')),
  needs_company boolean not null default false,
  needs_role boolean not null default false,
  show_contact boolean not null default false,
  show_jd boolean not null default false,
  show_found_via boolean not null default false,
  has_followup boolean not null default false,
  followup_first_days int not null default 3,
  followup_gap_days int not null default 4,
  followup_max int not null default 2,
  counts_as_application boolean not null default true,  -- false for referral asks
  sort int not null default 0,
  active boolean not null default true
);

create table entries (
  id uuid primary key default gen_random_uuid(),
  channel_id int not null references channels(id),
  applied_on date not null,                   -- IST date
  created_at timestamptz not null default now(),
  company text, role text, contact text, job_url text, jd_text text,
  resume text, found_via text, notes text,
  status text not null default 'applied'
    check (status in ('applied','replied','interview','offer','rejected','ghosted','dropped')),
  status_updated_at timestamptz not null default now(),
  follow_up_due date,
  follow_ups_done int not null default 0
);
create index on entries (applied_on);
create index on entries (channel_id, applied_on);
create index on entries (follow_up_due) where follow_up_due is not null;
create index on entries (lower(company));

create table followup_log (
  id serial primary key,
  entry_id uuid not null references entries(id) on delete cascade,
  done_on date not null,
  created_at timestamptz not null default now()
);

create table checklist_items (
  id serial primary key,
  name text not null,
  note text,
  sort int not null default 0,
  active boolean not null default true
);

create table checklist_log (
  item_id int not null references checklist_items(id) on delete cascade,
  done_on date not null,
  primary key (item_id, done_on)
);

create table saved_searches (
  id serial primary key,
  checklist_item_id int references checklist_items(id) on delete set null,
  label text not null,
  kind text not null check (kind in ('google','linkedin_jobs','linkedin_hashtag','url')),
  text text not null,
  sort int not null default 0
);

create table settings (key text primary key, value jsonb not null);
```

### Seed data

**channels** (card, name, mode, flags):

| card | name | mode | notes |
|---|---|---|---|
| Cold email | Cold email | detailed | needs_company, show_contact, show_found_via, has_followup |
| Cold DM | Cold DM | detailed | needs_company, show_contact, show_found_via, has_followup |
| Easy apply | Easy apply | detailed | company (optional), resume, notes |
| LinkedIn | LinkedIn apply | detailed | needs_company, needs_role, show_contact (multi-line), optional followup |
| LinkedIn | LinkedIn referral ask | detailed | active = false (deprecated from UI, rows kept) |
| Career page | Company career page | detailed | needs_company, needs_role, show_jd (always visible), show_contact (multi-line), show_found_via, optional followup |
| Job boards | Instahyre, Naukri, Unstop, Indeed, WorkIndia, Foundit, Shine, Placement India, Jobhai, Cutshort, Wellfound, Hirist, Internshala, Y Combinator | tap | 14 channels; multi-line "Company - Role" textarea with batch logging |

**settings:**
- `daily_target`: 25
- `resumes`: ["Java resume", "MERN resume", "Python resume"]
- `found_via_options`: ["Telegram", "WhatsApp", "LinkedIn search", "Google search", "Reddit", "Job board alert", "Direct"]
- `duplicate_lookback_days`: 90

**checklist_items:** "Applied to all jobs from Telegram", "Applied to all jobs from WhatsApp", "LinkedIn search done (hashtags and boolean)", "Google boolean search done", "Reddit jobs checked".

**saved_searches:** one `google` search attached to "Google boolean search done" with text `site:jobs.lever.co "associate software engineer" (Bangalore OR India)`. The owner adds the rest in the UI.

## 4. Business rules

**Counting.** Daily total = entries where `applied_on = todayIST()` and the channel has `counts_as_application = true`. Referral asks show on their own card but are excluded from the total and from response-rate "applications" counts; the dashboard shows them as a separate stat.

**Follow-up scheduling.** On insert, if `channel.has_followup`, set `follow_up_due = applied_on + followup_first_days`.

**Due list.** Entries where `status = 'applied'`, `follow_up_due <= todayIST()` and `follow_ups_done < followup_max`. Overdue items stay in the list until acted on (they roll over, never disappear).

**Actions on a due item:**
- *Followed up*: insert a `followup_log` row dated today, increment `follow_ups_done`. If `follow_ups_done < followup_max`, set `follow_up_due = today + followup_gap_days`, otherwise set it to null.
- *Got reply*: set `status = 'replied'`, clear `follow_up_due`.
- *Drop*: set `status = 'dropped'`, clear `follow_up_due`.

Any manual status change away from `applied` clears `follow_up_due`.

**Follow-ups done today** = count of `followup_log` where `done_on = todayIST()`.

**Streak.** Consecutive days, ending today or yesterday, where the day's total reached `daily_target`. Today does not break the streak until the day has passed.

**Duplicate warning.** When the user types a company in any detailed form, look up entries with the same `lower(trim(company))` in the last `duplicate_lookback_days`. If any exist, show a non-blocking inline note listing their channel and date. Never block submission.

**Checklist streak.** Per item, consecutive days with a `checklist_log` row.

**Saved search URLs** (build in code from `kind` and `text`):
- `google`: `https://www.google.com/search?q=` + encoded text
- `linkedin_jobs`: `https://www.linkedin.com/jobs/search/?keywords=` + encoded text (the owner may append `&f_TPR=r86400` for the last 24 hours)
- `linkedin_hashtag`: `https://www.linkedin.com/feed/hashtag/` + tag without `#`
- `url`: use `text` as is (used for Reddit pages and anything else)

Every saved search shows an **Open** button (new tab) and a **Copy** button (copies `text`).

## 5. Pages

### `/` Today (main page, the only screen used daily)

1. **Top strip**: today's total vs target (progress bar), current streak, and red badge "N follow-ups due".
2. **Channel cards**, grouped by `card`, laid out in a responsive grid. Every card shows today's count for its channels.
   - *Cold email & Cold DM*: Company (required), Contacts (multi-line), Resume (with "Other..."), Found via, Extra notes. One entry per company.
   - *Easy apply*: Company (optional), Resume, Extra notes, and the +1 button. Enter submits; blank company still logs.
   - *LinkedIn apply*: Company (required), Role, Contacts (big multi-line box), "Remind me to follow up" checkbox (auto-checked when Contacts is non-empty), Resume, Extra notes. No referral tab.
   - *Career page*: Posting URL & Job description always visible, Company (required), Role, Contacts (multi-line), "Remind me to follow up" checkbox, Resume, Found via, Extra notes.
   - *Job boards*: Grid of larger boxes (4 per row on desktop, 3 on tablet, 1-2 on mobile). Textarea for "Company - Role" per line, "Log N" button, Ctrl+Enter submit, blank box logs 1 blank entry, batch logged with single Undo.
   - Resume dropdown has "Other..." option displaying custom text box. Custom names used before appear in dropdown afterwards. Sticky per card.
   - `show_found_via`: boolean flag. True on Cold email, Cold DM, Career page; False on Easy apply, LinkedIn apply, Job boards.
3. **Follow-ups due today** panel: list of due entries with company, channel, days since sent, and buttons **Followed up**, **Got reply**, **Drop**. Show the count of follow-ups done today.
4. **Before bed** section: the active checklist items as checkboxes. Each item shows its streak and its saved searches with Open and Copy buttons. Ticking writes a `checklist_log` row for today; unticking deletes it.

### `/applications`

Table of entries, newest first. Filters: channel, status, resume, found-via, date range, company text search. Inline status dropdown per row. Row click opens a detail drawer (edit all fields, view JD, follow-up history). A "group by company" toggle shows all touches per company together.

### `/insights`

- Entries per day, last 7 and 30 days (bar chart), with the target as a reference line.
- Per channel: applied, replied, interview, response rate.
- Per resume: same columns.
- Per found-via: same columns.
- Simple funnel: applied, replied, interview, offer.
- Checklist completion over the last 14 days per item.

Response rate = (entries with status in replied, interview, offer, rejected) / entries, shown only for channels with at least 10 entries, otherwise show the raw counts.

### `/settings`

CRUD for: channels (name, card, mode, flags, follow-up days, gap, max, active, sort), checklist items, saved searches, daily target, resume names, found-via options. A **Download CSV** button exports all entries.

### `/login`

Single password field.

## 6. UX requirements

- Mobile friendly: the owner logs from a phone. Large tap targets on cards, no horizontal scroll.
- Dark mode support.
- Logging an entry from the main page must take one interaction for tap channels and one short form for detailed ones. Do not add confirmation dialogs to logging.
- Optimistic UI for counters and checkboxes.

## 7. Auth

- `POST /api/login` compares the submitted password with `APP_PASSWORD` using a timing-safe comparison and sets an httpOnly, secure, sameSite=lax session cookie (signed JWT with `jose`, signed with `SESSION_SECRET`, 30 day expiry).
- Next.js middleware blocks every route except `/login`, `/api/login` and `/api/cron/*` when the cookie is missing or invalid.
- Server actions must also verify the session, not rely on middleware alone.
- `/api/cron/*` routes require `Authorization: Bearer ${CRON_SECRET}`.

## 8. v2 (do not build until asked)

- Daily morning email via Vercel Cron (`0 3 * * *` = 8:30 AM IST) using Resend: count and list of follow-ups due, plus yesterday's missed checklist items.
- CSV import.
- Per-company timeline page.
- Optional PWA install.

## 9. Build milestones

1. **M0 Setup**: Next.js project, Tailwind, shadcn/ui, Drizzle schema and migration, seed script, `todayIST()` helper with tests, env handling.
2. **M1 Auth**: login page, session cookie, middleware, server action session check.
3. **M2 Main page logging**: channel cards, tap and detailed entry, undo, sticky dropdowns, top strip totals and streak, duplicate warning.
4. **M3 Follow-ups**: scheduling on insert, Due today panel, the three actions, follow-ups-done stat.
5. **M4 Checklist and saved searches**: Before bed section, streaks, Open and Copy buttons.
6. **M5 Applications list**: filters, inline status, detail drawer, group by company.
7. **M6 Settings and CSV export**: all CRUD screens, download CSV.
8. **M7 Insights**: charts and per-channel, per-resume, per-source tables.
9. **M8 Deploy**: Vercel project, Neon connection, env vars, smoke test on mobile.

## 10. Acceptance criteria

- Logging a job-board entry takes one tap and the count updates instantly; Undo removes it.
- A cold email logged today appears in "Due today" exactly 3 days later, and after "Followed up" reappears 4 days after that, then never again.
- An entry logged at 11:30 PM IST counts for that IST day, not the next.
- Adding a new job board or checklist item in Settings requires no code change and appears on the main page immediately.
- Referral asks never increase the daily total.
- Every page except `/login` is inaccessible without the password.
- The Google boolean search saved search opens a correctly encoded Google results page and copies the exact text.
- Dark mode and mobile layout both work on the main page.

## 11. Instructions to the build agent

- Follow the milestones in order and stop after each for review.
- Where this spec is silent, choose the simplest option that keeps daily logging fast, and note the choice in a `DECISIONS.md` file.
- Do not add features from section 8 or anything outside this spec without asking.
- Write unit tests for `todayIST()`, follow-up scheduling, the due-list query and streak calculation.

