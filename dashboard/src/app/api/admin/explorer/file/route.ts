import { NextRequest, NextResponse } from 'next/server';
import {
  authorizeSuperAdminRequest,
  readTextFile,
  writeTextFile,
} from '@/server/explorer-fs';

export async function GET(req: NextRequest) {
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.code, message: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const relPath = searchParams.get('path') || '';

  if (!relPath) {
    return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
  }

  try {
    const file = await readTextFile(relPath);
    return NextResponse.json(file);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'FAILED_READ_FILE';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.code, message: auth.error }, { status: auth.status });
  }

  try {
    const body = (await req.json()) as {
      path?: string;
      content?: string;
    };
    if (!body.path || typeof body.content !== 'string') {
      return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
    }
    const saved = await writeTextFile(body.path, body.content);
    return NextResponse.json({ ok: true, ...saved });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'FAILED_WRITE_FILE';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
