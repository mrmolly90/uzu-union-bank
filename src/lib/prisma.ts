/* Prisma client configuration: Vercel uses the shared remote Turso database;
   local development can use a SQLite file. Vercel Blob file replication is
   disabled because replacing whole database files can lose concurrent writes. */

import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const TMP_DB_DIR = '/tmp/prisma';
const TMP_DB_PATH = path.join(TMP_DB_DIR, 'uzu_bank.db');

/** Ensure the /tmp/prisma directory exists. */
function ensureTmpDir(): void {
  if (!fs.existsSync(TMP_DB_DIR)) {
    fs.mkdirSync(TMP_DB_DIR, { recursive: true });
  }
}

function hasTursoDatabase(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL?.trim());
}

/** Create a Prisma client for the configured database provider. */
async function createPrismaClient(): Promise<PrismaClient> {
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET?.trim()) {
    throw new Error('JWT_SECRET must be configured in production.');
  }

  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (process.env.VERCEL && !tursoUrl) {
    throw new Error('TURSO_DATABASE_URL must be configured on Vercel; refusing to use ephemeral SQLite storage.');
  }

  if (tursoUrl) {
    const isLocalFile = tursoUrl.startsWith('file:');
    const isRemoteLibSQL = tursoUrl.startsWith('libsql://') || tursoUrl.startsWith('https://');
    const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

    if (!isLocalFile && !isRemoteLibSQL) {
      throw new Error('TURSO_DATABASE_URL must use file:, libsql:, or https:.');
    }

    if (isRemoteLibSQL && !authToken) {
      throw new Error('TURSO_AUTH_TOKEN must be configured for a remote Turso database.');
    }
    if (process.env.VERCEL && !isRemoteLibSQL) {
      throw new Error('Vercel requires a remote TURSO_DATABASE_URL; local SQLite files are not persistent.');
    }

    const [{ createClient }, { PrismaLibSQL }] = await Promise.all([
      import('@libsql/client'),
      import('@prisma/adapter-libsql'),
    ]);
    const client = createClient({
      url: tursoUrl,
      ...(authToken ? { authToken } : {}),
    });

    return new PrismaClient({
      adapter: new PrismaLibSQL(client),
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  // Fallback to local SQLite
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    datasources: { db: { url: resolveDatabaseUrl() } },
  });
}

function resolveDatabaseUrl(): string {
  ensureTmpDir();
  if (process.env.VERCEL) {
    throw new Error('Vercel cannot use local SQLite storage; configure TURSO_DATABASE_URL.');
  }
  const configuredUrl = process.env.DATABASE_URL?.trim();
  if (!configuredUrl) {
    throw new Error('DATABASE_URL must be configured for local SQLite development.');
  }
  if (!configuredUrl.startsWith('file:')) {
    throw new Error('Local DATABASE_URL must use a SQLite file: URL.');
  }
  return configuredUrl;
}

/**
 * Ensure the local SQLite schema includes all application tables and columns.
 */
async function ensureLatestSchema(prisma: PrismaClient): Promise<void> {
  try {
    // ─── CORE TABLES (created when local development starts with an empty DB) ───
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "User" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "email" TEXT NOT NULL UNIQUE,
        "passwordHash" TEXT NOT NULL,
        "bankPinHash" TEXT,
        "fullName" TEXT NOT NULL,
        "countryCode" TEXT NOT NULL,
        "kycStatus" TEXT NOT NULL DEFAULT 'PENDING',
        "twoFactorEnabled" INTEGER NOT NULL DEFAULT 0,
        "twoFactorSecret" TEXT,
        "transferPaused" INTEGER NOT NULL DEFAULT 0,
        "phone" TEXT,
        "dob" TEXT,
        "address" TEXT,
        "occupation" TEXT,
        "idNumber" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      )
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Admin" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "email" TEXT NOT NULL UNIQUE,
        "passwordHash" TEXT NOT NULL,
        "fullName" TEXT NOT NULL,
        "role" TEXT NOT NULL DEFAULT 'ADMIN',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      )
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Account" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "currency" TEXT NOT NULL,
        "balance" DECIMAL NOT NULL DEFAULT 0,
        "ledgerLockedBalance" DECIMAL NOT NULL DEFAULT 0,
        "accountNumber" TEXT NOT NULL UNIQUE,
        "accountType" TEXT NOT NULL DEFAULT 'CHECKING',
        "isActive" INTEGER NOT NULL DEFAULT 1,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL,
        FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE
      )
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Transaction" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "sourceAccountId" TEXT NOT NULL,
        "destinationBankSwift" TEXT NOT NULL,
        "destinationIban" TEXT NOT NULL,
        "destinationBankName" TEXT NOT NULL DEFAULT '',
        "sourceAmount" DECIMAL NOT NULL,
        "sourceCurrency" TEXT NOT NULL,
        "destinationAmount" DECIMAL NOT NULL,
        "destinationCurrency" TEXT NOT NULL,
        "exchangeRate" DECIMAL NOT NULL,
        "fee" DECIMAL NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'INITIATED',
        "blockchainTxHash" TEXT,
        "iso20022Payload" TEXT,
        "failureReason" TEXT,
        "initiatedById" TEXT NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL,
        "destinationAccountId" TEXT,
        FOREIGN KEY ("sourceAccountId") REFERENCES "Account" ("id"),
        FOREIGN KEY ("initiatedById") REFERENCES "User" ("id")
      )
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Notification" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "message" TEXT NOT NULL,
        "type" TEXT NOT NULL DEFAULT 'INFO',
        "read" INTEGER NOT NULL DEFAULT 0,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE
      )
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "RefreshToken" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "token" TEXT NOT NULL UNIQUE,
        "expiresAt" DATETIME NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE
      )
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "AuditLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "action" TEXT NOT NULL,
        "ipAddress" TEXT,
        "userAgent" TEXT,
        "metadata" TEXT,
        "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE
      )
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ExchangeRate" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "base" TEXT NOT NULL,
        "quote" TEXT NOT NULL,
        "rate" DECIMAL NOT NULL,
        "bid" DECIMAL NOT NULL,
        "ask" DECIMAL NOT NULL,
        "updatedAt" DATETIME NOT NULL,
        UNIQUE("base", "quote")
      )
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CryptoAddress" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "symbol" TEXT NOT NULL UNIQUE,
        "name" TEXT NOT NULL,
        "network" TEXT NOT NULL,
        "address" TEXT NOT NULL,
        "minDeposit" TEXT NOT NULL DEFAULT '',
        "isActive" INTEGER NOT NULL DEFAULT 1,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      )
    `).catch(() => {});

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CryptoDeposit" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "symbol" TEXT NOT NULL,
        "amount" TEXT NOT NULL,
        "blockchainTxHash" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'PENDING',
        "adminId" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL,
        FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE
      )
    `).catch(() => {});

    // ─── INDEXES ───
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "Account_userId_idx" ON "Account"("userId")`
    ).catch(() => {});
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "Transaction_initiatedById_idx" ON "Transaction"("initiatedById")`
    ).catch(() => {});
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "Transaction_sourceAccountId_idx" ON "Transaction"("sourceAccountId")`
    ).catch(() => {});
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "Notification_userId_idx" ON "Notification"("userId")`
    ).catch(() => {});
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "RefreshToken_userId_idx" ON "RefreshToken"("userId")`
    ).catch(() => {});
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "CryptoDeposit_userId_idx" ON "CryptoDeposit"("userId")`
    ).catch(() => {});

    // Older local SQLite databases may not have this column.
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "User" ADD COLUMN "transferPaused" INTEGER NOT NULL DEFAULT 0`
    ).catch((e) => {
      if (!String(e?.message || e).toLowerCase().includes('duplicate column') &&
          !String(e?.message || e).toLowerCase().includes('already exists')) {
        console.error('[Prisma] transferPaused ALTER failed (non-fatal):', e?.message || e);
      }
    });
  } catch (err) {
    console.error('[Prisma] ensureLatestSchema non-fatal error:', err instanceof Error ? err.message : String(err));
  }
}

/** Retained for existing route call sites; Vercel Blob is no longer a DB store. */
export async function syncDbToBlob(): Promise<void> {
  return;
}

export async function checkDbHealth(): Promise<{
  dbExists: boolean;
  dbSize: number;
  dbPath: string;
  isVercel: boolean;
  databaseProvider: 'turso' | 'sqlite' | 'unconfigured';
}> {
  const usesTurso = hasTursoDatabase();
  const dbExists = usesTurso || (!process.env.VERCEL && fs.existsSync(TMP_DB_PATH));
  return {
    dbExists,
    dbSize: dbExists && !usesTurso ? fs.statSync(TMP_DB_PATH).size : 0,
    dbPath: usesTurso
      ? 'remote Turso database'
      : process.env.VERCEL
        ? 'not configured'
        : TMP_DB_PATH,
    isVercel: !!process.env.VERCEL,
    databaseProvider: usesTurso ? 'turso' : process.env.VERCEL ? 'unconfigured' : 'sqlite',
  };
}

/** Get the process Prisma singleton, connected to shared Turso on Vercel. */
export async function getPrisma(): Promise<PrismaClient> {
  if (process.env.VERCEL && !hasTursoDatabase()) {
    throw new Error('TURSO_DATABASE_URL must be configured on Vercel; refusing to use ephemeral SQLite storage.');
  }

  if (globalForPrisma.prisma) return globalForPrisma.prisma;

  const client = await createPrismaClient();
  if (!hasTursoDatabase()) {
    await ensureLatestSchema(client);
  }
  globalForPrisma.prisma = client;
  return client;
}

/** Reset Prisma client (only for seed/restore operations, not regular writes). */
export async function resetPrisma(): Promise<void> {
  if (hasTursoDatabase()) return;

  if (globalForPrisma.prisma) {
    try {
      await globalForPrisma.prisma.$disconnect();
    } catch {
      // Ignore disconnect errors
    }
    delete globalForPrisma.prisma;
  }
}

/** Compatibility no-op: Turso reads are already shared across instances. */
export async function unsnapshotBeforeRead(): Promise<void> {
  return;
}

/**
 * Compatibility no-op: writes go directly to the shared database.
 */
export async function unsnapshotBeforeWrite(): Promise<void> {
  return;
}

/** Retry a failed database query once; retained for existing route call sites. */
export async function withUnsnapshot<T>(
  label: string,
  query: () => Promise<T>
): Promise<T> {
  try {
    return await query();
  } catch (err) {
    // Query failed — unsnapshot and retry once
    console.log(`[${label}] Unsnapshot retry after error:`, err instanceof Error ? err.message : String(err));
    try {
      await resetPrisma();
    } catch (e) {
      console.log(`[${label}] Unsnapshot failed:`, e instanceof Error ? e.message : String(e));
    }
    return await query();
  }
}

/** Retry a failed database query once; retained for existing route call sites. */
export async function withUnsnapshotForce<T>(
  label: string,
  query: () => Promise<T>
): Promise<T> {
  try {
    return await query();
  } catch (err) {
    // Query failed — reset a local client and retry once.
    console.log(`[${label}] Unsnapshot retry after error:`, err instanceof Error ? err.message : String(err));
    try {
      await resetPrisma();
    } catch (e) {
      console.log(`[${label}] Unsnapshot failed:`, e instanceof Error ? e.message : String(e));
    }
    return await query();
  }
}

/** Retained compatibility retry for route call sites that expect null handling. */
export async function withUnsnapshotNull<T>(
  label: string,
  query: () => Promise<T | null>
): Promise<T | null> {
  const result = await query();
  if (result !== null && result !== undefined) return result;

  // Retry null results once to preserve existing route behavior.
  console.log(`[${label}] Null result — retrying query...`);
  try {
    await resetPrisma();
  } catch (e) {
    console.log(`[${label}] Unsnapshot failed:`, e instanceof Error ? e.message : String(e));
  }
  return await query();
}
