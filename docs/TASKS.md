# Replique — Implementation Tickets

> Statuses: `pending` | `in_progress` | `done`

---

## Phase 1 — Foundations

### T1.1 Initialize the Next.js project
- `npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir=false --import-alias="@/*" --use-npm --no-turbopack`
- Configure `tsconfig.json` (paths, `@/` alias)
- Add dependencies: `imapflow`, `better-sqlite3`, `lucide-react`
- Add devDependencies: `@types/better-sqlite3`
- Create `.env.example` with `EMAIL_PASSWORD=` variable
- Add `.env.local` to `.gitignore`
- Verify `next dev` starts without error

### T1.2 Configure shadcn/ui
- Run `npx shadcn@latest init` (style: default, base color: Slate, CSS variables: yes)
- Configure `components.json`
- Install required components:
  - `button`, `input`, `card`, `badge`, `select`, `label`, `separator`, `table`, `sheet`, `skeleton`, `alert`, `toast`, `sonner`

### T1.3 Create the database schema and layer
- File: `lib/db.ts`
- SQLite initialization via `better-sqlite3`
- Create tables: `config` (non-sensitive settings only), `profile`, `processed_emails`
- Email password is excluded from the database — loaded from `process.env.EMAIL_PASSWORD`
- Export helpers: `getConfig()`, `setConfig()`, `saveProfile()`, `getProfile()`, `markProcessed()`, `isProcessed()`, `listDrafts()`, `deleteDraftEntry()`
- Handle automatic creation of `replique.db` file in `.gitignore`

### T1.4 Define TypeScript types
- File: `lib/types.ts`
- Interfaces: `Profile`, `EmailMessage`, `DraftEmail`, `AppConfig`
- Utility types (optionals, etc.)

### T1.5 Create prompt templates
- File: `lib/prompts.ts`
- Constant `LEARN_PROMPT` — template for style analysis
- Function `buildLearnPrompt(emailText: string): string`
- Constant `GENERATE_PROMPT` — template for reply generation
- Function `buildGeneratePrompt(profile: Profile, email: EmailMessage): string`

### T1.6 Create the configuration module (env + DB)
- File: `lib/config.ts`
- Function `loadConfig(): AppConfig` — merges `process.env.EMAIL_PASSWORD` with SQLite settings
- Function `saveConfig(config: Partial<AppConfig>): void` — writes non-sensitive settings to SQLite
- Function `getPasswordStatus(): boolean` — checks if `EMAIL_PASSWORD` is set in environment
- Password is readable only server-side, never exposed to the client

### ✅ V1 — Phase 1 Validation

| # | Test | Type | Command / Action |
|---|---|---|---|
| V1.1 | `next dev` starts without error | Automatic | `npm run dev` → port 3000 accessible |
| V1.2 | `npm run build` passes | Automatic | `npm run build` → exit code 0 |
| V1.3 | All shadcn/ui components can be imported | Manual | Open `http://localhost:3000` → no 500 error |
| V1.4 | SQLite database auto-creates | Automatic | Start the project → `replique.db` file created |
| V1.5 | DB CRUD helpers work | Automatic | Import and run `getConfig/setConfig` via a Node test |
| V1.6 | TypeScript types are correct | Automatic | `npx tsc --noEmit` passes without error |
| V1.7 | Prompt functions return non-empty strings | Automatic | Import and call both builders with mock data |
| V1.8 | `.env.local` is in `.gitignore` | Automatic | Check `grep ".env.local" .gitignore` → found |
| V1.9 | `loadConfig()` merges env + DB without exposing password | Automatic | SET `EMAIL_PASSWORD`, call → `password: true` in return |

---

## Phase 2 — API: Email & LLM

### T2.1 Implement IMAP connection
- File: `lib/mail.ts`
- Function `connect(config: AppConfig): Promise<IMAPClient>`
- Function `disconnect(client: IMAPClient): Promise<void>`
- Handle connection errors (invalid password, unreachable server)
- Automatic detection of Gmail drafts folder (`[Gmail]/Drafts` or `[Gmail]/Brouillons`)

### T2.2 Implement fetching sent emails
- File: `lib/mail.ts`
- Function `fetchSentEmails(client: IMAPClient, limit: number): Promise<EmailMessage[]>`
- Connect to `Sent` / `[Gmail]/Envoyés` folder
- Sort by date descending, limit count
- Extract: subject, from, date, text body

### T2.3 Implement inbox fetching
- File: `lib/mail.ts`
- Function `fetchInbox(client: IMAPClient): Promise<EmailMessage[]>`
- Connect to `INBOX`
- Filter unseen or unprocessed emails (check `processed_emails`)
- Return list with body excerpt

### T2.4 Implement Gmail draft creation
- File: `lib/mail.ts`
- Function `createDraft(client: IMAPClient, to: string, subject: string, body: string): Promise<number>` (returns draft UID)
- Build full RFC 2822 message (headers: From, To, Subject, Date, Message-ID)
- `APPEND` to drafts folder with `\Draft` flags

### T2.5 Implement draft deletion
- File: `lib/mail.ts`
- Function `deleteDraft(client: IMAPClient, draftUid: number): Promise<void>`
- Open drafts folder
- Mark message `\Deleted` + `EXPUNGE`

### T2.6 Implement Ollama client (dependency of T2.7)
- File: `lib/generator.ts`
- Function `callOllama(prompt: string, model: string, temperature?: number): Promise<string>`
- `fetch` to `http://localhost:11434/api/generate`
- Error handling (Ollama not running, model not found)
- Configurable timeout

### T2.7 Implement style analysis (depends on T2.6)
- File: `lib/learner.ts`
- Function `learnStyle(emails: EmailMessage[], model: string): Promise<Profile>`
- Build prompt via `prompts.ts`
- Call Ollama (`generator.ts`)
- Parse JSON response from the LLM
- Fallback: if parsing fails, extract with basic regex

### T2.8 Implement reply generation
- File: `lib/generator.ts`
- Function `generateReply(profile: Profile, email: EmailMessage, model: string): Promise<string>`
- Build prompt via `prompts.ts`
- Call Ollama
- Return raw response (single string)

### ✅ V2 — Phase 2 Validation

| # | Test | Type | Command / Action |
|---|---|---|---|
| V2.1 | `connect()` fails cleanly with bad password | Automatic | Call with invalid credentials → explicit error |
| V2.2 | `connect()` succeeds with valid credentials | Manual | Execute with real app password → connection OK |
| V2.3 | `fetchSentEmails()` returns emails | Manual | Call with limit=5 → non-empty array |
| V2.4 | `fetchInbox()` returns new emails | Manual | Call → returns unread emails |
| V2.5 | `createDraft()` creates a visible draft in Gmail | Manual | Call → check `mail.google.com/#drafts` |
| V2.6 | `deleteDraft()` removes the draft | Manual | Call with draft_uid → disappears from Gmail |
| V2.7 | `callOllama()` returns a response | Automatic | Call with Ollama running → non-empty string |
| V2.8 | `learnStyle()` returns a valid Profile | Automatic | Call with 3 mock emails + Ollama → profile with all fields filled |
| V2.9 | `generateReply()` returns a response | Automatic | Call with profile + mock email → non-empty string |
| V2.10 | All error cases are covered | Automatic | Ollama off → error "Ollama not running" |

---

## Phase 3 — API Routes

### T3.1 Settings route — GET/PUT
- File: `app/api/settings/route.ts`
- `GET`: read config (SQLite + `process.env.EMAIL_PASSWORD` via `loadConfig()`)
  - `email.password` → `true` if set in `.env.local`, `false` otherwise
  - Never expose the actual password value
- `PUT`: validate and save non-sensitive settings to SQLite
  - Password cannot be modified via the API — only in `.env.local`
- Return 400 if required fields are missing

### T3.2 Learn route — POST
- File: `app/api/learn/route.ts`
- Body: `{ limit?: number, model?: string }`
- IMAP connection, fetch Sent emails, call `learnStyle`
- Save profile to database
- Return the `Profile`

### T3.3 Inbox route — GET
- File: `app/api/inbox/route.ts`
- IMAP connection, fetch inbox
- Filter already processed via `processed_emails`
- Return the list

### T3.4 Inbox/[id] route — GET
- File: `app/api/inbox/[id]/route.ts`
- IMAP connection
- Fetch a specific email by UID
- Return full email (text + html)

### T3.5 Generate/[id] route — POST
- File: `app/api/generate/[id]/route.ts`
- Body: `{ model?: string }`
- Read email from IMAP
- Read profile from SQLite
- Call `generateReply`
- Create Gmail draft via `createDraft`
- Mark email as processed in `processed_emails`
- Return response + draft_uid
- Edge case: no profile → error 400 "Train the model first"

### T3.6 Drafts route — GET
- File: `app/api/drafts/route.ts`
- Read drafts from `processed_emails` (those with non-null `draft_uid`)
- Return the list

### T3.7 Drafts route — DELETE
- File: `app/api/drafts/[id]/route.ts`
- IMAP connection
- Delete draft via `deleteDraft`
- Delete entry from `processed_emails`

### ✅ V3 — Phase 3 Validation

| # | Test | Type | Command / Action |
|---|---|---|---|
| V3.1 | `GET /api/settings` returns config | Manual | `curl http://localhost:3000/api/settings` → JSON with `email` and `llm` |
| V3.2 | `PUT /api/settings` saves config | Manual | `curl -X PUT -d '{"email":{"username":"test"}}' ...` → 200, then GET → updated value |
| V3.3 | `PUT /api/settings` validates fields | Automatic | Send empty body → 400 |
| V3.4 | `POST /api/learn` returns a profile | Manual | Call with valid Gmail credentials → 200 + Profile JSON |
| V3.5 | `POST /api/learn` without config → error | Automatic | Clear config → 400 "Configure email first" |
| V3.6 | `GET /api/inbox` returns a list | Manual | Call → array of EmailMessage |
| V3.7 | `GET /api/inbox/[id]` returns a full email | Manual | Call with valid UID → email with text + html |
| V3.8 | `GET /api/inbox/[id]` with invalid UID → error | Automatic | Call with non-existent UID → 404 |
| V3.9 | `POST /api/generate/[id]` creates a draft | Manual | Call with unprocessed email + existing profile → returns response + draft_uid |
| V3.10 | `POST /api/generate/[id]` without profile → error | Automatic | Delete profile → 400 "Train the model first" |
| V3.11 | `GET /api/drafts` returns drafts | Manual | Create a draft → GET /api/drafts → contains it |
| V3.12 | `DELETE /api/drafts/[id]` deletes the draft | Manual | Call → draft disappears from GET /api/drafts and Gmail |
| V3.13 | `npm run build` passes after phase 3 | Automatic | `npm run build` → exit code 0 |

---

## Phase 4 — UI Components

### T4.1 Create the navigation sidebar
- File: `components/sidebar.tsx`
- Links: Dashboard, Learn, Inbox, Drafts, Settings
- lucide-react icons for each item
- Active indicator (highlight)
- Responsive: sheet drawer on mobile, fixed sidebar on desktop

### T4.2 Create the main layout
- File: `app/layout.tsx`
- Sidebar + content area
- Inter font via Google Fonts
- Metadata (title, description)

### T4.3 Create the email-list component
- File: `components/email-list.tsx`
- Props: `EmailMessage[]`, `onSelect: (uid) => void`
- shadcn/ui Table: From, Subject, Date, excerpt
- Badge "new" for unread
- Clickable link to `/inbox/[id]`

### T4.4 Create the email-detail component
- File: `components/email-detail.tsx`
- Props: `EmailMessage`
- Header: From, To, Subject, Date
- Body (plain text, sanitize HTML if present)
- Loading state during generation

### T4.5 Create the style-profile component
- File: `components/style-profile.tsx`
- Props: `Profile`
- Display tone (colored badge), greeting, signature
- Tags for stylistic traits
- Analyzed email example (expandable)

### T4.6 Create the draft-preview component
- File: `components/draft-preview.tsx`
- Props: `DraftEmail`
- Display To, Subject, body excerpt
- "Open in Gmail" link
- "Delete" button
- "pending" / "done" badge

### T4.7 Create the settings form
- File: `components/settings-form.tsx`
- Email Section:
  - IMAP server (pre-filled `imap.gmail.com`), username
  - Password: disabled field with status ✅ "Set in .env.local" or ❌ "Not set"
  - Note: "Set your Gmail App Password in `.env.local`" with link to docs
- LLM Section: Ollama URL (pre-filled `http://localhost:11434`), model (default `mistral`), temperature (slider 0-1)
- "Test Connection" button (checks IMAP + Ollama separately)
- "Save" button
- Confirmation toast

### ✅ V4 — Phase 4 Validation

| # | Test | Type | Command / Action |
|---|---|---|---|
| V4.1 | Sidebar shows all links and active highlight | Manual | Navigate between pages → correct link is highlighted |
| V4.2 | Responsive sidebar: drawer on mobile | Manual | Resize window < 768px → sidebar becomes a hamburger menu |
| V4.3 | Layout displays sidebar + content without overlap | Manual | Check on desktop and mobile |
| V4.4 | EmailList renders a table with From, Subject, Date | Manual | Pass mock props → table visible |
| V4.5 | EmailDetail displays header and body | Manual | Pass a mock email → all sections visible |
| V4.6 | EmailDetail shows a loader during loading | Manual | Pass `loading=true` → spinner/skeleton visible |
| V4.7 | StyleProfile displays tone, greeting, signature, traits | Manual | Pass a mock profile → badges and tags visible |
| V4.8 | DraftPreview displays To, Subject, excerpt, actions | Manual | Pass a mock draft → card with "Open Gmail" and "Delete" buttons |
| V4.9 | SettingsForm pre-fills with values | Manual | Pass props → inputs pre-filled |
| V4.10 | SettingsForm saves and shows a toast | Manual | Fill in and click Save → green confirmation toast |
| V4.11 | `npm run build` passes | Automatic | `npm run build` → exit code 0 |

---

## Phase 5 — Pages

### T5.1 Dashboard Page
- File: `app/page.tsx`
- API calls: `GET /api/settings` (for status), `GET /api/inbox` (for counter), `GET /api/drafts` (for counter)
- Display:
  - IMAP status card (✅/❌)
  - Ollama status card (✅/❌)
  - "Emails to process" card (count)
  - "Drafts pending" card (count)
  - Latest learned profile (date, tone)

### T5.2 Learn Page
- File: `app/learn/page.tsx`
- Input: number of emails to analyze (default from config)
- "Analyze My Style" button
- Call: `POST /api/learn`
- Loader spinner (skeleton)
- Display profile via `StyleProfile` component
- Error message if LLM or IMAP unavailable

### T5.3 Inbox Page
- File: `app/inbox/page.tsx`
- Call: `GET /api/inbox` on mount
- Display via `EmailList` component
- Manual refresh (refresh button)
- Empty state: "No new emails"
- Loader skeleton

### T5.4 Inbox/[id] Page
- File: `app/inbox/[id]/page.tsx`
- Call: `GET /api/inbox/[id]` on mount
- Display via `EmailDetail` component
- "Generate Draft" button
- Call: `POST /api/generate/[id]`
- Result: response displayed in an editable textarea
- "Save as Draft" button → push to Gmail
- Confirmation: toast + "View in Drafts" button
- State: "No profile trained yet" if no profile

### T5.5 Drafts Page
- File: `app/drafts/page.tsx`
- Call: `GET /api/drafts` on mount
- Display list of `DraftPreview` components
- "Open Gmail" button (external link)
- Delete button → `DELETE /api/drafts/[id]`
- Empty state: "No drafts"

### T5.6 Settings Page
- File: `app/settings/page.tsx`
- Call: `GET /api/settings` on mount (pre-fill form)
- Display via `SettingsForm` component
- Save: `PUT /api/settings`
- Success/error toast

### ✅ V5 — Phase 5 Validation

| # | Test | Type | Command / Action |
|---|---|---|---|
| V5.1 | Dashboard shows IMAP/Ollama status and counters | Manual | Open `/` → cards visible with ✅/❌ and counts |
| V5.2 | Dashboard shows latest learned profile | Manual | After `/learn` → back to `/` → profile visible |
| V5.3 | Learn Page: input limit + button + profile result | Manual | Enter limit=10, click → spinner then profile displayed |
| V5.4 | Learn Page: error if LLM is off | Manual | Turn off Ollama, click → red error message |
| V5.5 | Inbox Page: email list with refresh | Manual | Open `/inbox` → table, click refresh → update |
| V5.6 | Inbox Page: empty state | Manual | Empty inbox → "No new emails" displayed |
| V5.7 | Inbox/[id] Page: displays full email | Manual | Click an email → header + body visible |
| V5.8 | Inbox/[id] Page: reply generation | Manual | Click "Generate Draft" → response displayed in textarea |
| V5.9 | Inbox/[id] Page: variant selection → draft created | Manual | Select a variant → toast + link to Drafts |
| V5.10 | Inbox/[id] Page: no profile → blocking message | Manual | Clear profile → "Train the model first" message |
| V5.11 | Drafts Page: draft list | Manual | Create drafts → list with buttons |
| V5.12 | Drafts Page: deletion | Manual | Click Delete → draft disappears + toast |
| V5.13 | Drafts Page: "Open Gmail" opens Gmail | Manual | Click → new tab to mail.google.com |
| V5.14 | Settings Page: form pre-filled and saves | Manual | Open `/settings` → values, edit, Save → toast |
| V5.15 | Full navigation without error | Manual | Browse all pages → no console errors |
| V5.16 | `npm run build` passes | Automatic | `npm run build` → exit code 0 |

---

## Phase 6 — Finishing Touches

### T6.1 Global error handling
- Wrap API routes with try/catch
- Return consistent JSON responses: `{ error: string, details?: string }`
- Pages: display shadcn/ui Alert on error
- Handle cases: Ollama not running, IMAP auth failed, profile missing

### T6.2 Empty and loading states
- Dashboard: skeleton cards
- Inbox: empty state "No new emails"
- Drafts: empty state "No drafts"
- Learn: button disabled until settings are configured
- Inbox/[id]: generate disabled if no profile

### T6.3 Responsive
- Sidebar: sheet drawer < 768px, fixed sidebar > 768px
- Tables: horizontal scroll on mobile
- Cards: vertical stack on mobile

### T6.4 Cleanup and documentation
- `.gitignore`: add `replique.db`, `.next/`, `node_modules/`, `.env.local`
- `README.md`: installation instructions, Gmail + Ollama configuration
- `README.md`: explain `.env.local` setup (copy `.env.example`, edit `EMAIL_PASSWORD`)
- Verify `npm run build` passes without error

### ✅ V6 — Phase 6 Validation

| # | Test | Type | Command / Action |
|---|---|---|---|
| V6.1 | All API routes return `{ error }` on failure | Automatic | Test each route without config → consistent JSON error |
| V6.2 | All pages show an Alert on API error | Manual | Disconnect Ollama, navigate → Alert visible |
| V6.3 | Dashboard shows skeleton cards during loading | Manual | Refresh → skeletons visible < 1s |
| V6.4 | Inbox: "No new emails" state | Manual | Empty inbox → empty message |
| V6.5 | Drafts: "No drafts" state | Manual | No drafts → empty message |
| V6.6 | Learn: button disabled if settings empty | Manual | Delete config → button grayed out |
| V6.7 | Inbox/[id]: Generate button disabled if no profile | Manual | No profile → button grayed out + tooltip |
| V6.8 | Sidebar adapts to viewport | Manual | Desktop (fixed) / Mobile (hamburger sheet) |
| V6.9 | Tables scrollable horizontally on mobile | Manual | Resize < 480px → horizontal scroll possible |
| V6.10 | `.gitignore` protects sensitive files | Automatic | Check `replique.db` and `.env` are in `.gitignore` |
| V6.11 | `npm run build` passes without warnings | Automatic | `npm run build` → exit code 0 |
| V6.12 | `npm run lint` passes (ESLint) | Automatic | `npm run lint` → 0 warnings |
| V6.13 | Full user flow test | Manual | Settings → Learn → Inbox → Generate → Drafts → Gmail |

---

