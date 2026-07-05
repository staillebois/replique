import Database from 'better-sqlite3';
import path from 'path';

const db = new Database(path.join(process.cwd(), 'replique.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS config (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profile (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    tone       TEXT,
    greeting   TEXT,
    signature  TEXT,
    avg_length INTEGER,
    traits     TEXT,
    sample     TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS processed_emails (
    uid        INTEGER PRIMARY KEY,
    subject    TEXT,
    from_addr  TEXT,
    date       TEXT,
    draft_uid  INTEGER,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

export function getConfig(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM config').all() as { key: string; value: string }[];
  const config: Record<string, string> = {};
  for (const row of rows) {
    config[row.key] = row.value;
  }
  return config;
}

export function setConfig(key: string, value: string): void {
  db.prepare('INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

export function saveProfile(profile: {
  tone: string;
  greeting: string;
  signature: string;
  avgLength: number;
  traits: string[];
  sample: string;
}): void {
  db.prepare(
    'INSERT INTO profile (tone, greeting, signature, avg_length, traits, sample) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(profile.tone, profile.greeting, profile.signature, profile.avgLength, JSON.stringify(profile.traits), profile.sample);
}

export function getProfile(): {
  id: number;
  tone: string;
  greeting: string;
  signature: string;
  avg_length: number;
  traits: string;
  sample: string;
  created_at: string;
} | undefined {
    return db.prepare('SELECT * FROM profile ORDER BY id DESC LIMIT 1').get() as {
    id: number;
    tone: string;
    greeting: string;
    signature: string;
    avg_length: number;
    traits: string;
    sample: string;
    created_at: string;
  } | undefined;
}

export function markProcessed(uid: number, subject: string, fromAddr: string, date: string, draftUid?: number): void {
  db.prepare(
    'INSERT OR REPLACE INTO processed_emails (uid, subject, from_addr, date, draft_uid) VALUES (?, ?, ?, ?, ?)'
  ).run(uid, subject, fromAddr, date, draftUid ?? null);
}

export function isProcessed(uid: number): boolean {
  const row = db.prepare('SELECT 1 FROM processed_emails WHERE uid = ?').get(uid);
  return !!row;
}

export function listDrafts(): {
  uid: number;
  subject: string;
  from_addr: string;
  date: string;
  draft_uid: number;
  created_at: string;
}[] {
  return db.prepare('SELECT * FROM processed_emails WHERE draft_uid IS NOT NULL ORDER BY created_at DESC').all() as {
    uid: number;
    subject: string;
    from_addr: string;
    date: string;
    draft_uid: number;
    created_at: string;
  }[];
}

export function deleteDraftEntry(uid: number): void {
  db.prepare('DELETE FROM processed_emails WHERE uid = ?').run(uid);
}
