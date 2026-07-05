# Replique — Security

## Security Model

- **Local-first** : everything runs on your machine, no data leaves your computer
- **No OAuth** : uses Gmail App Passwords stored in `.env.local`
- **Drafts only** : the app never sends emails automatically — you review and send manually
- **Password never exposed** : `EMAIL_PASSWORD` is server-side only via `process.env`, never returned by any API route

## What Must Never Be Committed

- `.env.local` or any `.env.*.local` file
- `replique.db` (contains email metadata and writing profile)
- Real credentials, API keys, tokens, or passwords in source code
- `node_modules/` or `.next/` build artifacts

## Pre-Commit Checklist

Run these checks before every commit or push:

```bash
# 1. No .env files are staged
git diff --cached --name-only | grep -E '\.env' && echo "FAIL: .env file staged" || echo "PASS"

# 2. replique.db is not staged
git diff --cached --name-only | grep 'replique.db' && echo "FAIL: database staged" || echo "PASS"

# 3. No hardcoded secrets in staged files
git diff --cached -S 'EMAIL_PASSWORD=' -- ':(exclude)*.md' ':(exclude).env.example' && echo "CHECK: review for real secrets" || echo "PASS"

# 4. Password is never exposed via API (only boolean)
! grep -rn "process.env.EMAIL_PASSWORD" app/api/ && echo "PASS" || echo "FAIL: password exposed in API route"

# 5. Build passes
npm run build 2>&1 | tail -1 | grep -q "successfully" && echo "PASS" || echo "FAIL: build error"

# 6. Lint passes
npm run lint 2>&1 | grep -q "error" && echo "FAIL: lint errors" || echo "PASS"
```

## Environment Variables

| Variable | Stored In | Purpose | Committed? |
|---|---|---|---|
| `EMAIL_PASSWORD` | `.env.local` | Gmail App Password | Never |
| IMAP server, username, LLM config | SQLite (`replique.db`) | Non-sensitive settings | Never |

## Incident Response

If a secret is accidentally committed:

1. Revoke the compromised credential immediately
2. Use `git filter-branch` or `git forget-blob` to remove it from history
3. Force-push the cleaned history
4. Notify any collaborators who may have pulled the compromised data
