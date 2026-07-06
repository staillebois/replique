# AGENTS.md — Replique

## Project state

Phase 1 (foundations) is done. Only `lib/` modules exist — no pages, no API routes, no UI components beyond shadcn/ui boilerplate. The project is Next.js 16 + App Router with `@/` aliasing the project root (not `src/`).

## Commands

```bash
npm run dev       # localhost:3000
npm run build     # typecheck + build (passes currently)
npm run lint      # ESLint
```

No test runner configured. No `src/` directory. Tailwind v4 via `@tailwindcss/postcss`.

## Architecture non-obvious bits

- **`replique.db`**: auto-created at project root by `lib/db.ts`. In `.gitignore`. WAL mode via `db.pragma('journal_mode = WAL')`.
- **`better-sqlite3`**: must stay in `next.config.ts` `serverExternalPackages` for Next.js server components.
- **Config merge** (`lib/config.ts`): SQLite stores non-sensitive settings (`email.imapServer`, `llm.model`, etc.). `EMAIL_PASSWORD` lives only in `.env.local` — never in DB, never in API responses. `loadConfig()` returns `password: boolean`.
- **Gmail folders**: use English names (`[Gmail]/Sent Mail`, `[Gmail]/Drafts`) with French fallback (`[Gmail]/Envoyés`, `[Gmail]/Brouillons`).
- **Ollama**: defaults to `http://localhost:11434`, model `mistral`, temperature `0.7`.

## Development workflow

- New code should reference `docs/SPECS.md` for architecture decisions and `docs/TASKS.md` for next steps.
- Git history should be compact — 2 commits max (one docs, one feature). Squash or fixup as needed.
- Secret safety: run `docs/SECURITY.md` pre-commit checks before creating commits.
- All prose/markdown (except README.md) lives in `docs/`. Code is 100% English.

## Key files to read first

- `docs/SPECS.md` — types, DB schema, prompt templates, API routes, IMAP details
- `docs/TASKS.md` — phased ticket list with validation steps
- `docs/SECURITY.md` — pre-commit checklist
- `lib/types.ts` — shared interfaces used everywhere
- `lib/db.ts` — SQLite schema + helpers
- `lib/config.ts` — env + DB merge pattern
