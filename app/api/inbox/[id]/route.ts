import { NextRequest, NextResponse } from 'next/server';
import { loadConfig } from '@/lib/config';
import { connect, disconnect, fetchEmailByUid } from '@/lib/mail';

function formatError(error: unknown): string {
  const err = error as any;
  return err.responseText ? `${err.message}: ${err.responseText}` : String(error);
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

    const client = await connect(config);
    try {
      const email = await fetchEmailByUid(client, uid);
      if (!email) {
        return NextResponse.json({ error: 'Email not found' }, { status: 404 });
      }
      return NextResponse.json(email);
    } finally {
      await disconnect(client);
    }
  } catch (error) {
    return NextResponse.json({ error: formatError(error) }, { status: 500 });
  }
}
