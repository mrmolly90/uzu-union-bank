import { NextRequest, NextResponse } from 'next/server';
import { getPrisma, withDatabaseRetry } from '@/lib/prisma';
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

    const deposits = await withDatabaseRetry('Crypto Deposits GET', async () => {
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
 * Records a user claim for independent manual review; it never credits an account.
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

  let body: { symbol?: unknown; amount?: unknown; blockchainTxHash?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const symbol = typeof body.symbol === 'string' ? body.symbol.trim().toUpperCase() : '';
  const amount = typeof body.amount === 'string' || typeof body.amount === 'number'
    ? String(body.amount).trim()
    : '';
  const blockchainTxHash = typeof body.blockchainTxHash === 'string'
    ? body.blockchainTxHash.trim()
    : '';
  const amountDigits = amount.replace('.', '').replace(/^0+/, '');

  if (!/^[A-Z0-9]{2,12}$/.test(symbol)) {
    return NextResponse.json({ error: 'Enter a valid crypto asset symbol.' }, { status: 400 });
  }
  if (!/^\d{1,30}(?:\.\d{1,18})?$/.test(amount) || !amountDigits) {
    return NextResponse.json({ error: 'Enter a positive amount with up to 18 decimal places.' }, { status: 400 });
  }
  if (!/^[\x21-\x7E]{10,256}$/.test(blockchainTxHash)) {
    return NextResponse.json({ error: 'Enter a valid blockchain transaction hash.' }, { status: 400 });
  }

  try {
    const result = await withDatabaseRetry('Crypto Deposit POST', async () => {
      const prisma = await getPrisma();
      const address = await prisma.cryptoAddress.findFirst({
        where: { symbol, isActive: true },
        select: { id: true },
      });
      if (!address) return { error: 'No active deposit address is configured for this asset.' };

      const duplicate = await prisma.cryptoDeposit.findFirst({
        where: { blockchainTxHash },
        select: { id: true },
      });
      if (duplicate) return { error: 'This transaction hash has already been submitted.' };

      const deposit = await prisma.cryptoDeposit.create({
        data: {
          userId: decoded.sub,
          symbol,
          amount,
          blockchainTxHash,
          status: 'PENDING',
        },
      });
      return { deposit };
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }
    return NextResponse.json({ deposit: result.deposit }, { status: 201 });
  } catch (err) {
    console.error('[Crypto Deposits POST]', err);
    return NextResponse.json({ error: 'Could not submit the deposit claim.' }, { status: 500 });
  }
}