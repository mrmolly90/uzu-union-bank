import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { getPrisma, checkDbHealth, unsnapshotBeforeRead } from '@/lib/prisma';
import { getJwtSecret } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function isAdminRequest(req: Request): boolean {
  const auth = req.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return false;

  try {
    const decoded = jwt.verify(auth.slice(7), getJwtSecret()) as { role?: string };
    return decoded.role === 'ADMIN' || decoded.role === 'SUPER_ADMIN';
  } catch {
    return false;
  }
}

export async function GET() {
  await unsnapshotBeforeRead();

  let dbError: string | undefined;

  try {
    const prisma = await getPrisma();
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    console.error('[Health] Database probe failed:', err);
    dbError = 'Database connection failed.';
  }

  const health = await checkDbHealth();

  return NextResponse.json({
    status: dbError ? 'error' : 'ok',
    database: {
      provider: health.databaseProvider,
      connected: !dbError,
      error: dbError,
    },
  });
}

export async function POST(req: Request) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let dbError: string | undefined;
  try {
    const prisma = await getPrisma();
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    console.error('[Health] Admin database probe failed:', err);
    dbError = 'Database connection failed.';
  }

  const health = await checkDbHealth();
  return NextResponse.json(
    {
      ok: !dbError,
      provider: health.databaseProvider,
      error: dbError,
    },
    { status: dbError ? 503 : 200 }
  );
}