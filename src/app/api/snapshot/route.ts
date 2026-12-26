import { NextRequest, NextResponse } from 'next/server';
import { withDatabaseRetry } from '@/lib/prisma';
import { verifyAccessToken } from '@/lib/auth';
import { takeUserSnapshot, verifySnapshot } from '@/lib/dbSnapshot';
import { DbSnapshotSchema } from '@/types/snapshot';

export const dynamic = 'force-dynamic';

/**
 * GET /api/snapshot
 * Returns a verified DB snapshot of the authenticated user's data.
 * Reads the authenticated user's current state directly from the database.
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

    const snapshot = await withDatabaseRetry('Snapshot GET', async () => {
      return takeUserSnapshot(decoded.sub);
    });

    return NextResponse.json({
      success: true,
      snapshot,
      message: 'DB snapshot verified — user store data is current',
    });
  } catch (err) {
    console.error('[Snapshot GET]', err);
    return NextResponse.json(
      { error: 'Failed to take DB snapshot.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/snapshot
 * Verifies an existing snapshot against the current DB state.
 * Use this to check if cached data is still accurate.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'No token provided.' }, { status: 401 });
    }

    const decoded = verifyAccessToken(authHeader.slice(7));
    if (!decoded) {
      return NextResponse.json({ error: 'Invalid or expired token.' }, { status: 401 });
    }

    const body: unknown = await req.json();
    const snapshotData = body && typeof body === 'object' && 'snapshot' in body
      ? body.snapshot
      : undefined;
    const parsedSnapshot = DbSnapshotSchema.safeParse(snapshotData);
    if (!parsedSnapshot.success) {
      return NextResponse.json({ error: 'Snapshot data required.' }, { status: 400 });
    }

    if (parsedSnapshot.data.user.id !== decoded.sub) {
      return NextResponse.json({ error: 'Snapshot does not belong to the authenticated user.' }, { status: 403 });
    }

    const result = await verifySnapshot(parsedSnapshot.data);

    return NextResponse.json({
      success: result.valid,
      ...result,
    });
  } catch (err) {
    console.error('[Snapshot POST]', err);
    return NextResponse.json(
      { error: 'Failed to verify snapshot.' },
      { status: 500 }
    );
  }
}