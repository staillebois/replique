import { NextRequest, NextResponse } from 'next/server';
import { loadConfig } from '@/lib/config';
import { connect, disconnect, fetchSentEmails } from '@/lib/mail';
import { learnStyle } from '@/lib/learner';
import { saveProfile } from '@/lib/db';

function formatError(error: unknown): string {
  const err = error as any;
  return err.responseText ? `${err.message}: ${err.responseText}` : String(error);
}

export async function POST(request: NextRequest) {
  try {
    const config = loadConfig();

    if (!config.email.username) {
      return NextResponse.json({ error: 'Configure email first' }, { status: 400 });
    }

    const body = await request.json().catch(() => ({}));
    const limit = body.limit ?? config.defaults.learnLimit;
    const model = body.model ?? config.llm.model;

    const client = await connect(config);
    try {
      const emails = await fetchSentEmails(client, limit);
      if (emails.length === 0) {
        return NextResponse.json({ error: 'No sent emails found' }, { status: 400 });
      }

      const profile = await learnStyle(emails, model);
      saveProfile(profile);

      return NextResponse.json(profile);
    } finally {
      await disconnect(client);
    }
  } catch (error) {
    return NextResponse.json({ error: formatError(error) }, { status: 500 });
  }
}
