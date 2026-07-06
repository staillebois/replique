import { ImapFlow } from 'imapflow';
import crypto from 'crypto';
import type { AppConfig, EmailMessage } from './types';
import { isProcessed } from './db';

function getBodyText(msg: any): string {
  const parts = msg.bodyParts;
  if (parts) {
    const plain = parts.get('1');
    if (plain) return (typeof plain === 'string' ? plain : plain.toString('utf-8')).replace(/\r\n/g, '\n').trim();
    const html = parts.get('2');
    if (html) return (typeof html === 'string' ? html : html.toString('utf-8')).replace(/<[^>]*>/g, '').replace(/\r?\n/g, '\n').trim();
  }
  return '';
}

async function tryMailboxOpen(client: ImapFlow, paths: string[]): Promise<string> {
  for (const path of paths) {
    try {
      await client.mailboxOpen(path);
      return path;
    } catch {
      // try next path
    }
  }

  try {
    const mailboxes = await client.list();
    const lowerNames = [...new Set(paths.map((p) => p.split(/[/.]/).pop()?.toLowerCase() || '').filter(Boolean))];
    for (const mb of mailboxes) {
      const name = mb.path.split(mb.delimiter || '/').pop()?.toLowerCase() || '';
      if (lowerNames.includes(name)) {
        await client.mailboxOpen(mb.path);
        return mb.path;
      }
    }
  } catch {
    // list failed, fall through to throw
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
  await tryMailboxOpen(client, ['[Gmail]/Sent Mail', '[Gmail]/Messages envoyés', '[Gmail]/Envoyés', '[Google Mail]/Sent Mail', '[Google Mail]/Messages envoyés', '[Google Mail]/Envoyés', 'Sent Mail', 'Sent']);

  const allUids = await client.search({ all: true });
  if (!allUids || allUids.length === 0) return [];

  const latestUids = allUids.slice(-limit);

  const messages: EmailMessage[] = [];
  for await (const msg of client.fetch(latestUids.join(','), {
    uid: true,
    envelope: true,
    bodyParts: ['1', '2'],
  })) {
    if (!msg.uid || !msg.envelope) continue;
    const from = msg.envelope.from?.[0];
    messages.push({
      uid: msg.uid,
      subject: msg.envelope.subject || '(no subject)',
      from: {
        name: from?.name || '',
        address: from?.address || '',
      },
      date: msg.envelope.date || new Date(),
      text: getBodyText(msg),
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

  const uids = allUids.slice(0, 50);

  const messages: EmailMessage[] = [];
  try {
    for await (const msg of client.fetch(uids.join(','), {
      uid: true,
      envelope: true,
      bodyParts: ['1', '2'],
    })) {
      if (!msg.uid || !msg.envelope) continue;
      if (isProcessed(msg.uid)) continue;

      const from = msg.envelope.from?.[0];
      messages.push({
        uid: msg.uid,
        subject: msg.envelope.subject || '(no subject)',
        from: {
          name: from?.name || '',
          address: from?.address || '',
        },
        date: msg.envelope.date || new Date(),
        text: getBodyText(msg),
        seen: false,
      });
    }
  } catch {
    // Some messages may fail to fetch (archived/deleted)
  }

  return messages;
}

export async function createDraft(client: ImapFlow, from: string, to: string, subject: string, body: string): Promise<number> {
  const draftsPath = await tryMailboxOpen(client, ['[Gmail]/Drafts', '[Gmail]/Brouillons', '[Google Mail]/Drafts', '[Google Mail]/Brouillons', 'Drafts']);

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

export async function fetchEmailByUid(client: ImapFlow, uid: number): Promise<EmailMessage | null> {
  await client.mailboxOpen('INBOX');

  for await (const msg of client.fetch([uid], {
    uid: true,
    envelope: true,
    bodyParts: ['1', '2'],
  })) {
    if (!msg.uid || !msg.envelope) return null;
    const from = msg.envelope.from?.[0];
    return {
      uid: msg.uid,
      subject: msg.envelope.subject || '(no subject)',
      from: {
        name: from?.name || '',
        address: from?.address || '',
      },
      date: msg.envelope.date || new Date(),
      text: getBodyText(msg),
      seen: false,
    };
  }
  return null;
}

export async function deleteDraft(client: ImapFlow, draftUid: number): Promise<void> {
  await tryMailboxOpen(client, ['[Gmail]/Drafts', '[Gmail]/Brouillons', '[Google Mail]/Drafts', '[Google Mail]/Brouillons', 'Drafts']);
  await client.messageDelete(draftUid, { uid: true });
  await client.mailboxClose();
}
