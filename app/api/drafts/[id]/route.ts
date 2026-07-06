import { NextRequest, NextResponse } from 'next/server';
import { loadConfig } from '@/lib/config';
import { connect, disconnect, deleteDraft } from '@/lib/mail';
import { deleteDraftEntry, listDrafts } from '@/lib/db';

function formatError(error: unknown): string {
  const err = error as any;
  return err.responseText ? `${err.message}: ${err.responseText}` : String(error);
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

    const drafts = listDrafts();
    const entry = drafts.find((d) => d.uid === uid);
    if (!entry || !entry.draft_uid) {
      return NextResponse.json({ error: 'Draft not found' }, { status: 404 });
    }

    const client = await connect(config);
    try {
      await deleteDraft(client, entry.draft_uid);
      deleteDraftEntry(uid);
      return NextResponse.json({ success: true });
    } finally {
      await disconnect(client);
    }
  } catch (error) {
    return NextResponse.json({ error: formatError(error) }, { status: 500 });
  }
}
