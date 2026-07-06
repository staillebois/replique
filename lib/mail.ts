import { ImapFlow } from 'imapflow';
import crypto from 'crypto';
import type { AppConfig, EmailMessage } from './types';
import { isProcessed } from './db';

async function tryMailboxOpen(client: ImapFlow, paths: string[]): Promise<string> {
  for (const path of paths) {
    try {
      await client.mailboxOpen(path);
      return path;
    } catch {
      // try next path
    }
  }
  throw new Error(`Could not open any mailbox: ${paths.join(', ')}`);
}

export async function connect(config: AppConfig): Promise<ImapFlow> {
  const client = new ImapFlow({
    host: config.email.imapServer,
    port: 993,
    auth: {
      user: config.email.username,
      pass: process.env.EMAIL_PASSWORD || '',
    },
    secure: true,
    logger: false,
  });
  await client.connect();
  return client;
}

export async function disconnect(client: ImapFlow): Promise<void> {
  await client.logout();
}

export async function fetchSentEmails(client: ImapFlow, limit: number): Promise<EmailMessage[]> {
  await tryMailboxOpen(client, ['[Gmail]/Sent Mail', '[Gmail]/Envoyés']);

  const allUids = await client.search({ all: true });
  if (!allUids || allUids.length === 0) return [];

  const latestUids = allUids.slice(-limit);

  const messages: EmailMessage[] = [];
  for await (const msg of client.fetch(latestUids.join(','), {
    uid: true,
    envelope: true,
    bodyParts: [''],
  })) {
    if (!msg.uid || !msg.envelope) continue;
    const from = msg.envelope.from?.[0];
    const body = msg.bodyParts?.get('');
    messages.push({
      uid: msg.uid,
      subject: msg.envelope.subject || '(no subject)',
      from: {
        name: from?.name || '',
        address: from?.address || '',
      },
      date: msg.envelope.date || new Date(),
      text: body ? body.toString('utf-8') : '',
      seen: true,
    });
  }

  messages.sort((a, b) => b.date.getTime() - a.date.getTime());
  return messages.slice(0, limit);
}

export async function fetchInbox(client: ImapFlow): Promise<EmailMessage[]> {
  await client.mailboxOpen('INBOX');

  const allUids = await client.search({ seen: false });
  if (!allUids || allUids.length === 0) return [];

  const messages: EmailMessage[] = [];
  for await (const msg of client.fetch(allUids.join(','), {
    uid: true,
    envelope: true,
    bodyParts: [''],
  })) {
    if (!msg.uid || !msg.envelope) continue;
    if (isProcessed(msg.uid)) continue;

    const from = msg.envelope.from?.[0];
    const body = msg.bodyParts?.get('');
    messages.push({
      uid: msg.uid,
      subject: msg.envelope.subject || '(no subject)',
      from: {
        name: from?.name || '',
        address: from?.address || '',
      },
      date: msg.envelope.date || new Date(),
      text: body ? body.toString('utf-8') : '',
      seen: false,
    });
  }

  return messages;
}

export async function createDraft(client: ImapFlow, from: string, to: string, subject: string, body: string): Promise<number> {
  const draftsPath = await tryMailboxOpen(client, ['[Gmail]/Drafts', '[Gmail]/Brouillons']);

  const raw = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: Re: ${subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@replique.local>`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    ``,
    body,
  ].join('\r\n');

  const result = await client.append(draftsPath, raw, ['\\Draft', '\\Seen']);
  if (!result || !result.uid) throw new Error('Failed to create draft: no UID returned');
  return result.uid;
}

export async function deleteDraft(client: ImapFlow, draftUid: number): Promise<void> {
  await tryMailboxOpen(client, ['[Gmail]/Drafts', '[Gmail]/Brouillons']);
  await client.messageDelete(draftUid, { uid: true });
  await client.mailboxClose();
}
