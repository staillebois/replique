import { NextResponse } from 'next/server';
import { loadConfig } from '@/lib/config';
import { connect, disconnect, fetchInbox } from '@/lib/mail';

function formatError(error: unknown): string {
  const err = error as any;
  return err.responseText ? `${err.message}: ${err.responseText}` : String(error);
}

export async function GET() {
  try {
    const config = loadConfig();

    if (!config.email.username) {
      return NextResponse.json({ error: 'Configure email first' }, { status: 400 });
    }

    const client = await connect(config);
    try {
      const emails = await fetchInbox(client);
      return NextResponse.json(emails);
    } finally {
      await disconnect(client);
    }
  } catch (error) {
    return NextResponse.json({ error: formatError(error) }, { status: 500 });
  }
}
