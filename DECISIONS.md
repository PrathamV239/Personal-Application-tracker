# Architecture & Implementation Decisions

This file tracks design and implementation choices made where the specification left flexibility, keeping speed of logging, reliability, and simplicity as primary criteria.

## Milestone 0: Setup
- **Next.js Version & Package Manager**: Using Next.js 15 (or 14) App Router with TypeScript, Tailwind CSS, shadcn/ui components, and Lucide icons.
- **ORM & DB**: Drizzle ORM with `@neondatabase/serverless`. Configured with `drizzle.config.ts` and migrations directory.
- **Test Framework**: Vitest for fast unit testing of business logic (`todayIST()`, follow-up scheduling, due-list queries, streak calculations).
- **Environment Handling**: Using `@t3-oss/env-nextjs` or a typed zod schema in `src/lib/env.ts` to ensure safe access to `DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET`, etc.
- **Date/Time Handling**: Centralized in `src/lib/date.ts` with strict `Asia/Kolkata` timezone calculations.

## Milestone 1: Authentication
- **Timing-Safe Comparison**: Hashes the submitted password and expected password with SHA-256 before comparing via `crypto.timingSafeEqual`, preventing length leakage and timing side-channel attacks.
- **Session Tokens**: Signed JWT with 30-day expiration using `jose`, stored in `httpOnly`, `sameSite=lax` cookie named `session`.
- **Edge Middleware**: Evaluates JWT signature on edge requests without requiring Node runtime or database roundtrips.
- **Server Action Protection**: All server mutations explicitly call `requireAuth()` verifying session cookie integrity directly.

## Milestone 2: Main Page Logging
- **Instant Optimistic Logging**: Both tap channels (single buttons and the 9 job boards) and detailed forms update UI counts optimistically and immediately upon user action.
- **Undo Flow**: After every log action, a non-intrusive floating toast appears with a 6-second countdown progress bar. Clicking Undo deletes the created row and decrements counts.
- **Sticky Form Preferences**: Resume selection and Found-via discovery sources are preserved in `localStorage` under keys `sticky_defaults_[card]` so high-volume loggers don't have to reselect their defaults.
- **Non-blocking Duplicate Detection**: As the user types in the company input, a debounced (300ms) query checks the database for touches on the same company within `duplicate_lookback_days` (default 90) and displays a non-blocking alert badge. Submission is never blocked.
- **Continuous Logging Ergonomics**: Submitting detailed channels automatically clears the company and role inputs while preserving sticky defaults, and refocuses the company input immediately for continuous typing.

## Milestone 2 Iteration: Main-Page Card Refinements
- **Dynamic & Reusable Resumes**: Added `ResumeSelect` component with "Other..." option. When selected, displays an inline text input for custom resume names (e.g. `php_dev resume`). Previously used custom names are retrieved distinct from `entries.resume` and automatically merged into the options list.
- **Targeted Discovery Sources (`show_found_via`)**: Added `show_found_via` boolean flag to `channels` table. Enabled strictly for Cold email, Cold DM, and Company career page. Disabled for Easy apply, LinkedIn apply, and all Job boards (where `found_via` remains `null`).
- **Contacts Multi-line Box & Extra Notes**: Detailed cards support multi-line `contact` input (one contact per line) and `notes` input for contextual outreach metadata.
- **LinkedIn Card Focus**: Deactivated `linkedin_referral_ask` (`active = false`, preserving past records) and removed the referral stat from the top strip.
- **Automatic & Configurable Follow-up Checkbox**: LinkedIn apply and Career page cards feature a "Remind me to follow up" checkbox that auto-checks whenever the Contacts box is non-empty, scheduling `follow_up_due` 3 days out.
- **Visible Career Page JD**: Posting URL and Job description text are permanently visible on the Career page card without collapsible toggles.
- **Easy Apply Ergonomics**: Company name is optional; Enter key or clicking button immediately logs (even with a blank company).
- **Job Board Batch Logging & New Channels**:
  - Expanded job boards to 14 channels (+ *Cutshort, Wellfound, Hirist, Internshala, Y Combinator*).
  - Responsive layout (4 boxes/row on desktop, 3 on tablet, 1-2 on mobile).
  - Each box includes a multi-line textarea parsing `Company - Role` (split on first ` - `) or plain company names.
  - Button dynamically reads `Log N` (or `Log 1 blank entry` if empty).
  - Supports `Ctrl+Enter` submission.
  - Entire batch is logged in a single database operation and can be reverted in one click via a single Undo toast.

## Milestone 3: Follow-ups
- **Follow-up Scheduling Logic**:
  - Cold email and Cold DM always schedule an initial follow-up on creation (`follow_up_due = today + 3 days`).
  - LinkedIn apply and Career page schedule a follow-up only when "Remind me to follow up" is checked (auto-checked if Contacts is non-empty).
- **Due Today Query**:
  - Filters entries where `status = 'applied'`, `follow_up_due <= todayIST()`, and `follow_ups_done < channel.followup_max`.
  - Overdue items roll over day by day until explicitly acted on.
  - Top strip red badge and Due panel count are tied 1:1 and clicking the badge scrolls smoothly to `#followups`.
- **Follow-up Actions**:
  - `Followed up`: writes a record to `followup_log` for today, increments `follow_ups_done`, and if still under max (2), schedules the next reminder 4 days later (`today + 4 days`); otherwise clears `follow_up_due`.
  - `Got reply`: transitions status to `'replied'` and clears `follow_up_due`.
  - `Drop`: transitions status to `'dropped'` and clears `follow_up_due`.
- **Dev Test Fast-Forward**: Included a dedicated server action and UI button (`Test Due Today`) as well as an npm script `npm run test:due` to simulate follow-ups immediately without waiting 3 days.

## Milestone 4: Nightly Checklist & Saved Searches
- **Before Bed Section**:
  - Renders active checklist items with daily reset checkboxes.
  - Ticking/unticking updates `checklist_log` for today with optimistic UI updates.
  - Per-item streaks calculated consecutively ending today or yesterday (today does not break streak until the day concludes).
- **Saved Searches**:
  - Attached searches display search engine / provider icons.
  - `Open` button: opens dynamic URL in a new tab (`buildSavedSearchUrl`).
  - `Copy` button: copies query string to clipboard with an animated "Copied" feedback state.




