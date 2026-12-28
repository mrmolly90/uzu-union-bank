import { NextRequest, NextResponse } from 'next/server';
import { verifyAccessToken } from '@/lib/auth';
import { getPrisma, withDatabaseRetry } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!verifyAccessToken(authHeader.slice(7))) {
    return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
  }

  try {
    const addresses = await withDatabaseRetry('Crypto Addresses GET', async () => {
      const prisma = await getPrisma();
      return prisma.cryptoAddress.findMany({
        where: { isActive: true },
        select: { symbol: true, name: true, network: true, address: true, minDeposit: true },
        orderBy: { symbol: 'asc' },
      });
    });
    return NextResponse.json(addresses);
  } catch (err) {
    console.error('[Crypto Addresses GET]', err);
    return NextResponse.json({ error: 'Could not load crypto deposit addresses.' }, { status: 500 });
  }
}
