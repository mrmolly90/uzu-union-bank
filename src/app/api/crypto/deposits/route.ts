import { NextRequest, NextResponse } from 'next/server';
import { getPrisma, unsnapshotBeforeRead, withUnsnapshotForce } from '@/lib/prisma';
import { verifyAccessToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/crypto/deposits
 * Returns the authenticated user's crypto deposit requests.
 */
export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'No token provided.' }, { status: 401 });
    }

    const decoded = verifyAccessToken(authHeader.slice(7));
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
    }

    // Proactive unsnapshot: download freshest Blob BEFORE reading
    await unsnapshotBeforeRead();

    const deposits = await withUnsnapshotForce('Crypto Deposits GET', async () => {
      const prisma = await getPrisma();
      return prisma.cryptoDeposit.findMany({
        where: { userId: decoded.sub },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
    });

    return NextResponse.json(deposits);
  } catch (err) {
    console.error('[Crypto Deposits GET]', err);
    return NextResponse.json({ error: 'Failed to fetch deposits.' }, { status: 500 });
  }
}

/**
 * POST /api/crypto/deposits
 * Deposit submissions are unavailable until on-chain verification is integrated.
 */
export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'No token provided.' }, { status: 401 });
  }

  const decoded = verifyAccessToken(authHeader.slice(7));
  if (!decoded) {
    return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
  }

  return NextResponse.json(
    { error: 'Crypto deposits are unavailable until on-chain verification is configured.' },
    { status: 503 }
  );
}