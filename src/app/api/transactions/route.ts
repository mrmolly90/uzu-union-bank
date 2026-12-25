import { NextRequest, NextResponse } from 'next/server';
import { getPrisma, unsnapshotBeforeRead, withUnsnapshotForce } from '@/lib/prisma';
import { verifyAccessToken } from '@/lib/auth';

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'No token provided.' }, { status: 401 });
    }

    const decoded = verifyAccessToken(authHeader.slice(7));
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid token.' }, { status: 401 });
    }

    await unsnapshotBeforeRead();

    const transactions = await withUnsnapshotForce('Transactions GET', async () => {
      const prisma = await getPrisma();
      return prisma.transaction.findMany({
        where: { initiatedById: decoded.sub },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
    });

    return NextResponse.json(transactions);
  } catch (err) {
    console.error('[Transactions GET]', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'No token provided.' }, { status: 401 });
  }

  if (!verifyAccessToken(authHeader.slice(7))) {
    return NextResponse.json({ error: 'Invalid token.' }, { status: 401 });
  }

  // Never debit an account without a verified external processor and settlement path.
  return NextResponse.json(
    { error: 'Wire transfers are not currently available. No funds were moved or debited.' },
    { status: 503 }
  );
}
