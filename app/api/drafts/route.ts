import { NextResponse } from 'next/server';
import { listDrafts } from '@/lib/db';

export async function GET() {
  try {
    const drafts = listDrafts();
    return NextResponse.json(drafts);
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
