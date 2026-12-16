import { NextRequest, NextResponse } from 'next/server';
import {
  authorizeSuperAdminRequest,
  createEntry,
  deleteEntry,
  renameEntry,
} from '@/server/explorer-fs';

export async function POST(req: NextRequest) {
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.code, message: auth.error }, { status: auth.status });
  }

  try {
    const body = (await req.json()) as {
      path?: string;
      type?: 'directory' | 'file';
      content?: string;
    };
    if (!body.path || !body.type) {
      return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
    }
    const created = await createEntry(body.path, body.type, body.content ?? '');
    return NextResponse.json({ ok: true, ...created }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'FAILED_CREATE_ENTRY';
    const status =
      msg === 'ENTRY_ALREADY_EXISTS'
        ? 409
        : msg.includes('INVALID') || msg.includes('DENIED') || msg.includes('REQUIRED')
          ? 400
          : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.code, message: auth.error }, { status: auth.status });
  }

  try {
    const body = (await req.json()) as {
      fromPath?: string;
      toPath?: string;
    };
    if (!body.fromPath || !body.toPath) {
      return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
    }
    const renamed = await renameEntry(body.fromPath, body.toPath);
    return NextResponse.json({ ok: true, ...renamed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'FAILED_RENAME_ENTRY';
    const status =
      msg === 'SOURCE_NOT_FOUND'
        ? 404
        : msg === 'TARGET_ALREADY_EXISTS'
          ? 409
          : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.code, message: auth.error }, { status: auth.status });
  }

  try {
    const { searchParams } = new URL(req.url);
    let relPath = searchParams.get('path') || '';

    if (!relPath) {
      const json = (await req.json().catch(() => ({}))) as {
        path?: string;
      };
      relPath = json.path || '';
    }

    if (!relPath) {
      return NextResponse.json({ error: 'MISSING_FIELDS' }, { status: 400 });
    }
    const deleted = await deleteEntry(relPath);
    return NextResponse.json({ ok: true, ...deleted });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'FAILED_DELETE_ENTRY';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
