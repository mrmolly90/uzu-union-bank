import { NextRequest, NextResponse } from 'next/server';
import { verifyAccessToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!verifyAccessToken(authHeader.slice(7))) {
    return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
  }

  return NextResponse.json(
    { error: 'Crypto deposits are unavailable until on-chain verification is configured.' },
    { status: 503 }
  );
}
