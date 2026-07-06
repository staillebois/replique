import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import type { Profile } from '@/lib/types';
import { loadConfig } from '@/lib/config';
import { connect, disconnect, fetchEmailByUid, createDraft } from '@/lib/mail';
import { generateReply } from '@/lib/generator';
import { getProfile, markProcessed } from '@/lib/db';

function formatError(error: unknown): string {
  const err = error as any;
  return err.responseText ? `${err.message}: ${err.responseText}` : String(error);
}

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const uid = parseInt(id, 10);
    if (isNaN(uid)) {
      return NextResponse.json({ error: 'Invalid email UID' }, { status: 400 });
    }

    const config = loadConfig();

    if (!config.email.username) {
      return NextResponse.json({ error: 'Configure email first' }, { status: 400 });
    }

    const row = getProfile();
    if (!row) {
      return NextResponse.json({ error: 'Train the model first' }, { status: 400 });
    }

    const profile: Profile = {
      tone: row.tone as Profile['tone'],
      greeting: row.greeting,
      signature: row.signature,
      avgLength: row.avg_length,
      traits: JSON.parse(row.traits || '[]'),
      sample: row.sample,
    };

    const client = await connect(config);
    try {
      const email = await fetchEmailByUid(client, uid);
      if (!email) {
        return NextResponse.json({ error: 'Email not found' }, { status: 404 });
      }

      const model = config.llm.model;
      const reply = await generateReply(profile, email, model);

      const from = `${profile.greeting} <${config.email.username}>`;
      const draftUid = await createDraft(client, from, email.from.address, email.subject, reply);

      markProcessed(uid, email.subject, email.from.address, email.date.toISOString(), draftUid);

      return NextResponse.json({ reply, draftUid });
    } finally {
      await disconnect(client);
    }
  } catch (error) {
    return NextResponse.json({ error: formatError(error) }, { status: 500 });
  }
}
