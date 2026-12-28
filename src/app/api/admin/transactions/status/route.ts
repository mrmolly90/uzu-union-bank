import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { getPrisma, withDatabaseRetryIfNull } from '@/lib/prisma';
import { getJwtSecret } from '@/lib/auth';

function verifyAdmin(req: NextRequest) {
  const auth = req.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(auth.slice(7), getJwtSecret()) as any;
    // Customer access tokens are signed with the same secret but carry no role.
    if (!decoded || !decoded.role) return null;
    return decoded;
  } catch { return null; }
}

export async function PATCH(req: NextRequest) {
  const admin = verifyAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const prisma = await getPrisma();
    const { transactionId, status, failureReason } = await req.json();

    if (!transactionId || !status) {
      return NextResponse.json({ error: 'transactionId and status required' }, { status: 400 });
    }

    const validStatuses = ['INITIATED', 'HASHED', 'MULTISIG_PENDING', 'CLEARED', 'SETTLED', 'FAILED', 'REVERSED', 'REJECTED'];
    if (!validStatuses.includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const tx = await withDatabaseRetryIfNull('Admin Transaction Status', async () => {
      const p = await getPrisma();
      return p.transaction.findUnique({ where: { id: transactionId } });
    });
    if (!tx) return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });

    if (tx.status === 'PENDING_REVIEW') {
      if (status !== 'REJECTED') {
        return NextResponse.json(
          { error: 'Wire requests cannot be marked settled without an external payment processor.' },
          { status: 409 }
        );
      }

      const reason = typeof failureReason === 'string' && failureReason.trim()
        ? failureReason.trim().slice(0, 500)
        : 'Rejected during review';
      const rejected = await prisma.$transaction(async db => {
        const result = await db.transaction.updateMany({
          where: { id: transactionId, status: 'PENDING_REVIEW' },
          data: { status: 'REJECTED', failureReason: reason },
        });
        if (result.count === 0) return false;

        await db.notification.create({
          data: {
            userId: tx.initiatedById,
            title: 'Wire transfer request rejected',
            message: `Your wire transfer request was rejected during review: ${reason}.`,
            type: 'INFO',
          },
        });
        return true;
      });

      if (!rejected) {
        return NextResponse.json({ error: 'This wire request has already been reviewed.' }, { status: 409 });
      }
      return NextResponse.json({ success: true, status: 'REJECTED' });
    }

    if (status === 'REJECTED') {
      return NextResponse.json({ error: 'Only pending wire requests can be rejected.' }, { status: 400 });
    }

    if (tx.status === status) {
      return NextResponse.json({ success: true, status });
    }

    if (['INTERNAL', 'ACCOUNT-CREDIT', 'UZUADMIN', 'UZU-DOMESTIC'].includes(tx.destinationBankSwift)) {
      return NextResponse.json(
        { error: 'Posted internal ledger entries are status-locked. Record a separate audited correction instead.' },
        { status: 409 }
      );
    }

    const transitions: Record<string, string[]> = {
      INITIATED: ['CLEARED', 'SETTLED', 'FAILED', 'REVERSED'],
      HASHED: ['CLEARED', 'SETTLED', 'FAILED', 'REVERSED'],
      MULTISIG_PENDING: ['CLEARED', 'SETTLED', 'FAILED', 'REVERSED'],
      CLEARED: ['SETTLED', 'FAILED', 'REVERSED'],
      SETTLED: ['REVERSED'],
    };
    if (!transitions[tx.status]?.includes(status)) {
      return NextResponse.json({ error: `Cannot change transaction from ${tx.status} to ${status}.` }, { status: 409 });
    }

    const reason = typeof failureReason === 'string' && failureReason.trim()
      ? failureReason.trim().slice(0, 500)
      : null;
    const updated = await prisma.$transaction(async db => {
      const result = await db.transaction.updateMany({
        where: { id: transactionId, status: tx.status },
        data: {
          status,
          failureReason: status === 'FAILED' || status === 'REVERSED' ? reason : null,
        },
      });
      if (result.count === 0) return null;

      await db.notification.create({
        data: {
          userId: tx.initiatedById,
          title: 'Transaction status updated',
          message: `Your transaction was marked ${status.toLowerCase()} in internal records. This status update does not move or refund funds or confirm bank settlement.${reason ? ` ${reason}` : ''}`,
          type: 'INFO',
        },
      });
      return { success: true, status };
    });

    if (!updated) {
      return NextResponse.json({ error: 'Transaction status changed before this update could be applied.' }, { status: 409 });
    }
    return NextResponse.json(updated);
  } catch (err) {
    console.error('[Admin Transaction Status]', err);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}
