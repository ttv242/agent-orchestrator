import { NextRequest, NextResponse } from 'next/server';
import {
  authorizeSuperAdminRequest,
  readDirectoryEntries,
} from '@/server/explorer-fs';

export async function GET(req: NextRequest) {
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.code, message: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const relPath = searchParams.get('path') || '';
  const hidden =
    searchParams.get('hidden') === '1' || searchParams.get('hidden') === 'true';

  try {
    const data = await readDirectoryEntries(relPath, hidden);
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'FAILED_READ_TREE';
    const status =
      msg === 'PATH_TRAVERSAL_DENIED'
        ? 400
        : msg === 'NOT_A_DIRECTORY'
          ? 404
          : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
