import { createClient } from '@libsql/client/http';
import { PrismaClient } from '@prisma/client';
import { PrismaLibSQL } from '@prisma/adapter-libsql';
import { createHash } from 'node:crypto';

const BATCH_SIZE = 50;

async function insertBatches<T>(
  rows: T[],
  insert: (batch: T[]) => Promise<unknown>
): Promise<void> {
  for (let offset = 0; offset < rows.length; offset += BATCH_SIZE) {
    await insert(rows.slice(offset, offset + BATCH_SIZE));
  }
}

function digestRows(rows: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

async function main(): Promise<void> {
  const sourceUrl = process.env.SOURCE_DATABASE_URL?.trim();
  const destinationUrl = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (!sourceUrl?.startsWith('file:')) {
    throw new Error('SOURCE_DATABASE_URL must point to a local SQLite snapshot.');
  }
  if (!destinationUrl || (!destinationUrl.startsWith('libsql://') && !destinationUrl.startsWith('https://'))) {
    throw new Error('TURSO_DATABASE_URL must point to a remote Turso database.');
  }
  if (!authToken) {
    throw new Error('TURSO_AUTH_TOKEN must be configured for the remote destination.');
  }

  const source = new PrismaClient({
    datasources: { db: { url: sourceUrl } },
    log: ['error'],
  });
  const tursoClient = createClient({ url: destinationUrl, authToken });
  const destination = new PrismaClient({
    adapter: new PrismaLibSQL(tursoClient),
    log: ['error'],
  });

  try {
    const integrity = await source.$queryRawUnsafe<Array<{ integrity_check: string }>>(
      'PRAGMA integrity_check'
    );
    if (integrity[0]?.integrity_check !== 'ok') {
      throw new Error('Source SQLite snapshot failed its integrity check.');
    }
    const sourceUserColumns = await source.$queryRawUnsafe<Array<{ name: string }>>(
      'PRAGMA table_info("User")'
    );
    if (!sourceUserColumns.some((column) => column.name === 'transferPaused')) {
      await source.$executeRawUnsafe(
        'ALTER TABLE "User" ADD COLUMN "transferPaused" BOOLEAN NOT NULL DEFAULT false'
      );
    }
    const sourceTransactionColumns = await source.$queryRawUnsafe<Array<{ name: string }>>(
      'PRAGMA table_info("Transaction")'
    );
    const existingTransactionColumns = new Set(sourceTransactionColumns.map((column) => column.name));
    for (const column of [
      'beneficiaryName',
      'beneficiaryAddress',
      'beneficiaryCountry',
      'destinationBankAddress',
      'destinationBankCountry',
      'paymentPurpose',
    ]) {
      if (!existingTransactionColumns.has(column)) {
        await source.$executeRawUnsafe(
          `ALTER TABLE "Transaction" ADD COLUMN "${column}" TEXT NOT NULL DEFAULT ''`
        );
      }
    }

    const sourceTables = await source.$queryRawUnsafe<Array<{ name: string }>>(
      "SELECT name FROM sqlite_master WHERE type = 'table'"
    );
    const cryptoDeposits = sourceTables.some((table) => table.name === 'CryptoDeposit')
      ? await source.cryptoDeposit.findMany({ orderBy: { id: 'asc' } })
      : [];

    const [
      users,
      admins,
      accounts,
      notifications,
      cryptoAddresses,
      transactions,
      auditLogs,
      refreshTokens,
      exchangeRates,
    ] = await Promise.all([
      source.user.findMany({ orderBy: { id: 'asc' } }),
      source.admin.findMany({ orderBy: { id: 'asc' } }),
      source.account.findMany({ orderBy: { id: 'asc' } }),
      source.notification.findMany({ orderBy: { id: 'asc' } }),
      source.cryptoAddress.findMany({ orderBy: { id: 'asc' } }),
      source.transaction.findMany({ orderBy: { id: 'asc' } }),
      source.auditLog.findMany({ orderBy: { id: 'asc' } }),
      source.refreshToken.findMany({ orderBy: { id: 'asc' } }),
      source.exchangeRate.findMany({ orderBy: { id: 'asc' } }),
    ]);

    const sourceRows = [
      users,
      admins,
      accounts,
      notifications,
      cryptoAddresses,
      cryptoDeposits,
      transactions,
      auditLogs,
      refreshTokens,
      exchangeRates,
    ];
    if (sourceRows.every((rows) => rows.length === 0)) {
      throw new Error('Source SQLite snapshot is empty; refusing to migrate it.');
    }

    const destinationCounts = await Promise.all([
      destination.user.count(),
      destination.admin.count(),
      destination.account.count(),
      destination.notification.count(),
      destination.cryptoAddress.count(),
      destination.cryptoDeposit.count(),
      destination.transaction.count(),
      destination.auditLog.count(),
      destination.refreshToken.count(),
      destination.exchangeRate.count(),
    ]);
    if (destinationCounts.some((count) => count > 0)) {
      throw new Error('Destination is not empty; refusing to overwrite existing Turso data.');
    }

    await insertBatches(users, (batch) => destination.user.createMany({ data: batch }));
    await insertBatches(admins, (batch) => destination.admin.createMany({ data: batch }));
    await insertBatches(accounts, (batch) => destination.account.createMany({ data: batch }));
    await insertBatches(cryptoAddresses, (batch) => destination.cryptoAddress.createMany({ data: batch }));
    await insertBatches(cryptoDeposits, (batch) => destination.cryptoDeposit.createMany({ data: batch }));
    await insertBatches(transactions, (batch) => destination.transaction.createMany({ data: batch }));
    await insertBatches(auditLogs, (batch) => destination.auditLog.createMany({ data: batch }));
    await insertBatches(refreshTokens, (batch) => destination.refreshToken.createMany({ data: batch }));
    await insertBatches(notifications, (batch) => destination.notification.createMany({ data: batch }));
    await insertBatches(exchangeRates, (batch) => destination.exchangeRate.createMany({ data: batch }));

    const migratedRows = await Promise.all([
      destination.user.findMany({ orderBy: { id: 'asc' } }),
      destination.admin.findMany({ orderBy: { id: 'asc' } }),
      destination.account.findMany({ orderBy: { id: 'asc' } }),
      destination.notification.findMany({ orderBy: { id: 'asc' } }),
      destination.cryptoAddress.findMany({ orderBy: { id: 'asc' } }),
      destination.cryptoDeposit.findMany({ orderBy: { id: 'asc' } }),
      destination.transaction.findMany({ orderBy: { id: 'asc' } }),
      destination.auditLog.findMany({ orderBy: { id: 'asc' } }),
      destination.refreshToken.findMany({ orderBy: { id: 'asc' } }),
      destination.exchangeRate.findMany({ orderBy: { id: 'asc' } }),
    ]);
    const expectedCounts = sourceRows.map((rows) => rows.length);
    if (migratedRows.some((rows, index) =>
      rows.length !== expectedCounts[index] || digestRows(rows) !== digestRows(sourceRows[index])
    )) {
      throw new Error('Migration verification failed: source and destination records differ.');
    }

    console.log('SQLite-to-Turso migration completed; all table row counts verified.');
    console.log(`Users: ${users.length}, accounts: ${accounts.length}, transactions: ${transactions.length}`);
  } finally {
    await Promise.all([
      source.$disconnect(),
      destination.$disconnect(),
      tursoClient.close(),
    ]);
  }
}

main().catch((error: unknown) => {
  let message = error instanceof Error ? error.message : 'Unexpected migration error.';
  for (const secret of [process.env.TURSO_DATABASE_URL, process.env.TURSO_AUTH_TOKEN]) {
    if (secret) message = message.split(secret).join('[redacted]');
  }
  console.error(`SQLite-to-Turso migration failed: ${message}`);
  process.exitCode = 1;
});
