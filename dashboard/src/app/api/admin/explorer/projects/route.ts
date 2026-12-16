import { NextRequest, NextResponse } from 'next/server';
import {
  authorizeSuperAdminRequest,
  EXPLORER_ROOT,
} from '@/server/explorer-fs';

export async function GET(req: NextRequest) {
  const auth = authorizeSuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.code, message: auth.error }, { status: auth.status });
  }
  return NextResponse.json({
    root: EXPLORER_ROOT,
    projects: [EXPLORER_ROOT],
    defaultProject: EXPLORER_ROOT,
  });
}
