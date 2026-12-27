import { NextRequest, NextResponse } from 'next/server';
import { getPrisma, withDatabaseRetry } from '@/lib/prisma';
import { verifyAccessToken } from '@/lib/auth';
import { wireTransferBatchSchema } from '@/lib/validations';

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

    const transactions = await withDatabaseRetry('Transactions GET', async () => {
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

  const decoded = verifyAccessToken(authHeader.slice(7));
  if (!decoded) {
    return NextResponse.json({ error: 'Invalid token.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const parsed = wireTransferBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid wire transfer details.' },
      { status: 400 }
    );
  }

  try {
    const prisma = await getPrisma();
    const user = await withDatabaseRetry('Wire Transfer Request User', async () => {
      const db = await getPrisma();
      return db.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, transferPaused: true },
      });
    });

    if (!user) return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    if (user.transferPaused) {
      return NextResponse.json({ error: 'Wire transfer requests are paused for this account.' }, { status: 403 });
    }

    const sourceAccountIds = [...new Set(parsed.data.requests.map(request => request.sourceAccountId))];
    const sourceAccounts = await prisma.account.findMany({
      where: { id: { in: sourceAccountIds }, userId: decoded.sub, isActive: true },
      select: { id: true, currency: true },
    });
    const accountsById = new Map(sourceAccounts.map(account => [account.id, account]));
    if (sourceAccountIds.some(id => !accountsById.has(id))) {
      return NextResponse.json({ error: 'One or more source accounts are unavailable.' }, { status: 400 });
    }

    const exchangeRates = await prisma.exchangeRate.findMany();
    const preparedRequests = parsed.data.requests.map(request => {
      const sourceAccount = accountsById.get(request.sourceAccountId);
      if (!sourceAccount) return null;
      let exchangeRate = 1;

      if (sourceAccount.currency !== request.destinationCurrency) {
        const directRate = exchangeRates.find(rate =>
          rate.base === sourceAccount.currency && rate.quote === request.destinationCurrency
        );
        const inverseRate = exchangeRates.find(rate =>
          rate.base === request.destinationCurrency && rate.quote === sourceAccount.currency
        );
        exchangeRate = directRate
          ? Number(directRate.rate)
          : inverseRate
            ? 1 / Number(inverseRate.rate)
            : 0;
      }

      if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) {
        return null;
      }

      const fractionDigits = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: request.destinationCurrency,
      }).resolvedOptions().maximumFractionDigits;

      return {
        ...request,
        sourceCurrency: sourceAccount.currency,
        exchangeRate,
        destinationAmount: Number((request.sourceAmount * exchangeRate).toFixed(fractionDigits)),
      };
    });

    if (preparedRequests.some(request => request === null)) {
      return NextResponse.json(
        { error: 'An exchange-rate quote is unavailable for one or more requested currency pairs.' },
        { status: 422 }
      );
    }

    const createdRequests = await prisma.$transaction(async db => {
      const transactions = await Promise.all(preparedRequests.map(request => {
        if (!request) throw new Error('Wire transfer request could not be prepared.');
        return db.transaction.create({
          data: {
            sourceAccountId: request.sourceAccountId,
            destinationBankSwift: request.destinationBankSwift,
            destinationIban: request.destinationIban,
            destinationBankName: request.destinationBankName,
            beneficiaryName: request.beneficiaryName,
            beneficiaryAddress: request.beneficiaryAddress,
            beneficiaryCountry: request.beneficiaryCountry,
            destinationBankAddress: request.destinationBankAddress,
            destinationBankCountry: request.destinationBankCountry,
            paymentPurpose: request.paymentPurpose,
            sourceAmount: request.sourceAmount,
            sourceCurrency: request.sourceCurrency,
            destinationAmount: request.destinationAmount,
            destinationCurrency: request.destinationCurrency,
            exchangeRate: request.exchangeRate,
            fee: 0,
            status: 'PENDING_REVIEW',
            blockchainTxHash: null,
            initiatedById: decoded.sub,
          },
        });
      }));

      await db.notification.create({
        data: {
          userId: decoded.sub,
          title: 'Wire transfer requests received',
          message: `${transactions.length} wire transfer request${transactions.length === 1 ? '' : 's'} submitted for review. No funds were debited or reserved.`,
          type: 'INFO',
        },
      });

      return transactions;
    });

    return NextResponse.json({
      requests: createdRequests.map(request => ({
        id: request.id,
        status: request.status,
        createdAt: request.createdAt,
      })),
      message: 'Requests submitted for review. No funds were debited or reserved.',
    }, { status: 201 });
  } catch (err) {
    console.error('[Wire Transfer Request POST]', err);
    return NextResponse.json({ error: 'Could not submit wire transfer request.' }, { status: 500 });
  }
}
