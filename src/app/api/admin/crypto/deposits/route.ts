import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { getPrisma, unsnapshotBeforeRead, withUnsnapshotForce } from '@/lib/prisma';
import { getJwtSecret } from '@/lib/auth';

function verifyAdmin(req: NextRequest) {
  const auth = req.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(auth.slice(7), getJwtSecret()) as any;
    if (!decoded || !decoded.role) return null;
    return decoded;
  } catch { return null; }
}

/**
 * GET /api/admin/crypto/deposits
 * Returns ALL crypto deposit requests (PENDING first, then by date).
 */
export async function GET(req: NextRequest) {
  const admin = verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    // Proactive unsnapshot: download freshest Blob BEFORE reading
    await unsnapshotBeforeRead();

    const deposits = await withUnsnapshotForce('Admin Crypto Deposits GET', async () => {
      const prisma = await getPrisma();
      return prisma.cryptoDeposit.findMany({
        include: {
          user: { select: { id: true, fullName: true, email: true, countryCode: true } },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        take: 100,
      });
    });

    return NextResponse.json(deposits);
  } catch (err) {
    console.error('[Admin Crypto Deposits GET]', err);
    return NextResponse.json({ error: 'Failed to fetch deposits.' }, { status: 500 });
  }
}

/**
 * POST /api/admin/crypto/deposits
 * Deposit decisions are unavailable until on-chain verification is integrated.
 */
export async function POST(req: NextRequest) {
  const admin = verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  return NextResponse.json(
    { error: 'Crypto deposits cannot be processed until on-chain verification is configured.' },
    { status: 503 }
  );
}