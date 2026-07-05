# Replique — Specifications

> Architecture, types, API, and technical details.

---

## Pages

| Route | Page | Role |
|---|---|---|
| `/` | Dashboard | Connection status, counters |
| `/learn` | Learn | Style analysis (param `limit`) |
| `/inbox` | Inbox | Untreated emails |
| `/inbox/[id]` | Email detail | View + reply generation |
| `/drafts` | Drafts | Generated pending replies |
| `/settings` | Settings | Email + LLM config |

## API routes

| Method | Route | Role |
|---|---|---|
| `GET` | `/api/settings` | Read config |
| `PUT` | `/api/settings` | Save config |
| `POST` | `/api/learn` | Analyze Sent → returns Profile |
| `GET` | `/api/inbox` | List unprocessed inbox |
| `GET` | `/api/inbox/[id]` | Email detail |
| `POST` | `/api/generate/[id]` | LLM → generate → push Gmail Draft |
| `DELETE` | `/api/drafts/[id]` | Delete a draft |

---

## Directory Structure

```
replique/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                            # Dashboard
│   ├── learn/page.tsx
│   ├── inbox/page.tsx
│   ├── inbox/[id]/page.tsx
│   ├── drafts/page.tsx
│   ├── settings/page.tsx
│   └── api/
│       ├── settings/route.ts
│       ├── learn/route.ts
│       ├── inbox/route.ts
│       ├── inbox/[id]/route.ts
│       ├── generate/[id]/route.ts
│       └── drafts/[id]/route.ts
├── components/
│   ├── ui/                                 # shadcn/ui
│   ├── sidebar.tsx
│   ├── email-list.tsx
│   ├── email-detail.tsx
│   ├── style-profile.tsx
│   ├── draft-preview.tsx
│   └── settings-form.tsx
├── lib/
│   ├── types.ts                            # TS interfaces
│   ├── config.ts                           # config (env + DB)
│   ├── db.ts                               # better-sqlite3
│   ├── mail.ts                             # imapflow
│   ├── learner.ts                          # style analysis
│   ├── generator.ts                        # Ollama
│   └── prompts.ts                          # prompt templates
├── .env.example
├── replique.db                             # auto-created
└── (Next.js config files)
```

---

## SQLite Schema

```sql
CREATE TABLE config (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- Keys: email.imapServer, email.username, llm.model,
--        llm.ollamaUrl, llm.temperature, defaults.learnLimit
-- Email password is in .env.local, NOT here.

CREATE TABLE profile (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  tone       TEXT,        -- "formal" | "casual" | "neutral"
  greeting   TEXT,
  signature  TEXT,
  avg_length INTEGER,
  traits     TEXT,        -- JSON array
  sample     TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE processed_emails (
  uid        INTEGER PRIMARY KEY,
  subject    TEXT,
  from_addr  TEXT,
  date       TEXT,
  draft_uid  INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);
```

### DB Helpers (`lib/db.ts`)

| Function | Role |
|---|---|
| `getConfig()` | Read all key/value → `AppConfig` (without password) |
| `setConfig(key, value)` | Upsert a setting |
| `saveProfile(p)` | Insert a writing profile |
| `getProfile()` | Return the latest profile |
| `markProcessed(uid, draftUid?)` | Mark an email as processed |
| `isProcessed(uid)` | Check if an email has already been processed |
| `listDrafts()` | List processed_emails with non-null draft_uid |
| `deleteDraftEntry(uid)` | Delete the processed_emails entry |

### Initialization

```typescript
import Database from 'better-sqlite3';
import path from 'path';

const db = new Database(path.join(process.cwd(), 'replique.db'));
db.pragma('journal_mode = WAL');
// execute CREATE TABLE IF NOT EXISTS ...
```

---

## TypeScript Types (`lib/types.ts`)

```typescript
interface Profile {
  tone: 'formal' | 'casual' | 'neutral';
  greeting: string;
  signature: string;
  avgLength: number;
  traits: string[];
  sample: string;
}

interface EmailMessage {
  uid: number;
  subject: string;
  from: { name: string; address: string };
  date: Date;
  text: string;
  html?: string;
  seen: boolean;
}

interface DraftEmail {
  uid: number;
  to: string;
  subject: string;
  text: string;
  originalEmailUid: number;
  status: 'pending' | 'sent';
  createdAt: Date;
}

interface AppConfig {
  email: {
    imapServer: string;
    username: string;
    password: boolean;       // true if set in .env.local
  };
  llm: {
    model: string;
    ollamaUrl: string;
    temperature: number;
  };
  defaults: {
    learnLimit: number;
  };
}
```

---

## Configuration

- **Email password**: stored in `.env.local` (variable `EMAIL_PASSWORD`), never in the database
- **Other settings** (server, LLM model, temperature): stored in SQLite, editable from the UI
- `lib/config.ts`: merges `process.env.EMAIL_PASSWORD` + SQLite → `AppConfig`

---

## LLM Prompts (`lib/prompts.ts`)

### Learning Prompt

```
Analyze the following email sent by the user and extract their writing style.

Email:
{email text}

Extract: tone (formal/casual/neutral), greeting pattern, signature pattern,
average sentence length, vocabulary style, key stylistic traits.
Return a concise JSON object.
```

### Generation Prompt

```
You are writing a draft reply on behalf of {user_name}.

USER'S WRITING STYLE:
- Tone: {tone}
- Typical greeting: {greeting}
- Typical signature: {signature}
- Average length: {avg_length} words
- Traits: {traits}

EMAIL TO REPLY TO:
From: {sender}
Subject: {subject}
{body}

INSTRUCTIONS:
1. Imitate the user's writing style exactly.
2. Write only the reply body (greeting, body, signature).
3. Generate exactly 1 draft reply. Do not add extra options or variants.
4. Keep the same language as the received email.
```

---

## Technical Details — IMAP (Gmail)

### Connection

```typescript
import { IMAPClient } from 'imapflow';

const client = new IMAPClient({
  host: 'imap.gmail.com',
  port: 993,
  auth: {
    user: config.email.username,
    pass: process.env.EMAIL_PASSWORD,
  },
  secure: true,
  logger: false,
});
```

### Gmail Folders

| Function | Folder (English) | Folder (French) |
|---|---|---|
| Sent | `"[Gmail]/Sent Mail"` | `"[Gmail]/Envoyés"` |
| Drafts | `"[Gmail]/Drafts"` | `"[Gmail]/Brouillons"` |
| Inbox | `"INBOX"` | `"INBOX"` |

Detection: try the English name first, catch the error → try the French name.

### Creating a Draft (RFC 2822)

```typescript
import crypto from 'crypto';

const raw = [
  `From: ${from}`,
  `To: ${to}`,
  `Subject: Re: ${originalSubject}`,
  `Date: ${new Date().toUTCString()}`,
  `Message-ID: <${crypto.randomUUID()}@replique.local>`,
  `MIME-Version: 1.0`,
  `Content-Type: text/plain; charset="UTF-8"`,
  ``,
  replyBody,
].join('\r\n');

await client.append('Drafts', raw, ['\\Draft', '\\Seen']);
// returns: UID of the new message
```

### Deleting a Draft

```typescript
await client.mailboxOpen('Drafts');
await client.messageDelete(draftUid);
await client.messageExpunge();
```

---

## Technical Details — Ollama

### Endpoint

```
POST http://localhost:11434/api/generate
```

### Body

```json
{
  "model": "mistral",
  "prompt": "...",
  "stream": false,
  "temperature": 0.7
}
```

### Response

```json
{
  "model": "mistral",
  "response": "Generated text...",
  "done": true
}
```

### Timeout

The call can take 5-30s. Set a timeout of 120s.

### Errors

- `fetch` fails → `ECONNREFUSED` (Ollama not running)
- Status 200 with `"model not found"` in the response → model does not exist
- Bad JSON → `JSON.parse` fails

---

## shadcn/ui Components

`Button`, `Input`, `Card`, `Badge`, `Select`, `Label`, `Separator`, `Table`,
`Sheet`, `Skeleton`, `Alert`, `Toast`, `Sonner`.

---

## User Flow

1. **Settings** → configure email + LLM
2. **Learn** → click "Analyze my style" (param `limit`)
3. **Inbox** → browse unprocessed emails
4. **Inbox/[id]** → read the email → click "Generate Draft" → edit the reply if needed
5. The reply is pushed to the Gmail `[Gmail]/Drafts` folder
6. **Drafts** → list drafts → "Open in Gmail" link
7. The user reviews in Gmail and sends manually

---

## Excluded from v1

- OAuth2 (`.env.local` + app password)
- Direct sending (drafts only)
- LLM streaming
- Attachments
- UI authentication (local only)
- Automatic mode (manual trigger only)
