import { createClient } from '@libsql/client/http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const requiredTables = [
  'Account',
  'Admin',
  'AuditLog',
  'CryptoAddress',
  'CryptoDeposit',
  'ExchangeRate',
  'Notification',
  'RefreshToken',
  'Transaction',
  'User',
];

const requiredIndexes = [
  'CREATE INDEX IF NOT EXISTS "Account_userId_idx" ON "Account"("userId")',
  'CREATE INDEX IF NOT EXISTS "Transaction_initiatedById_idx" ON "Transaction"("initiatedById")',
  'CREATE INDEX IF NOT EXISTS "Transaction_sourceAccountId_idx" ON "Transaction"("sourceAccountId")',
  'CREATE INDEX IF NOT EXISTS "Notification_userId_idx" ON "Notification"("userId")',
  'CREATE INDEX IF NOT EXISTS "RefreshToken_userId_idx" ON "RefreshToken"("userId")',
  'CREATE INDEX IF NOT EXISTS "CryptoDeposit_userId_idx" ON "CryptoDeposit"("userId")',
];

async function main() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (!url) {
    throw new Error('TURSO_DATABASE_URL must be configured to set up the Turso schema.');
  }

  const isLocalFile = url.startsWith('file:');
  const isRemoteLibSQL = url.startsWith('libsql://') || url.startsWith('https://');

  if (!isLocalFile && !isRemoteLibSQL) {
    throw new Error('TURSO_DATABASE_URL must use file:, libsql:, or https:.');
  }

  if (isRemoteLibSQL && !authToken) {
    throw new Error('TURSO_AUTH_TOKEN must be configured for a remote Turso database.');
  }

  if (process.env.VERCEL && isLocalFile) {
    throw new Error('Vercel requires a remote Turso database, not a local SQLite file.');
  }

  const client = createClient({
    url,
    ...(authToken ? { authToken } : {}),
  });

  try {
    const result = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    );
    const tables = new Set(result.rows.map((row) => String(row.name)));
    const missingTables = requiredTables.filter((table) => !tables.has(table));

    if (tables.size === 0) {
      const schemaPath = resolve(process.cwd(), 'prisma/turso-schema.sql');
      const schema = (await readFile(schemaPath, 'utf8')).replace(/^\uFEFF/, '');
      await client.executeMultiple(schema);

      const initializedResult = await client.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
      );
      const initializedTables = new Set(initializedResult.rows.map((row) => String(row.name)));
      const stillMissing = requiredTables.filter((table) => !initializedTables.has(table));

      if (stillMissing.length > 0) {
        throw new Error(`Schema initialization is incomplete; missing tables: ${stillMissing.join(', ')}.`);
      }

      console.log('Initialized the empty SQLite-compatible database schema; no records were imported.');
      return;
    }

    if (missingTables.length === 1 && missingTables[0] === 'CryptoDeposit') {
      await client.execute(`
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
          CONSTRAINT "CryptoDeposit_userId_fkey"
            FOREIGN KEY ("userId") REFERENCES "User" ("id")
            ON DELETE RESTRICT ON UPDATE CASCADE
        )
      `);

      const updatedResult = await client.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
      );
      const updatedTables = new Set(updatedResult.rows.map((row) => String(row.name)));
      const stillMissing = requiredTables.filter((table) => !updatedTables.has(table));
      if (stillMissing.length > 0) {
        throw new Error(`Schema update is incomplete; missing tables: ${stillMissing.join(', ')}.`);
      }

      console.log('Added the missing CryptoDeposit table without changing existing records.');
    } else if (missingTables.length > 0) {
      throw new Error(
        `Database is non-empty but missing required tables (${missingTables.join(', ')}); refusing to alter it.`
      );
    }

    const userColumns = await client.execute('PRAGMA table_info("User")');
    if (!userColumns.rows.some((row) => String(row.name) === 'transferPaused')) {
      await client.execute(
        'ALTER TABLE "User" ADD COLUMN "transferPaused" BOOLEAN NOT NULL DEFAULT false'
      );
      console.log('Added the missing User.transferPaused column.');
    }

    const transactionColumns = await client.execute('PRAGMA table_info("Transaction")');
    const existingTransactionColumns = new Set(transactionColumns.rows.map((row) => String(row.name)));
    const requestColumns = [
      ['beneficiaryName', ''],
      ['beneficiaryAddress', ''],
      ['beneficiaryCountry', ''],
      ['destinationBankAddress', ''],
      ['destinationBankCountry', ''],
      ['paymentPurpose', ''],
    ];
    for (const [column, defaultValue] of requestColumns) {
      if (!existingTransactionColumns.has(column)) {
        await client.execute(
          `ALTER TABLE "Transaction" ADD COLUMN "${column}" TEXT NOT NULL DEFAULT '${defaultValue}'`
        );
        console.log(`Added the missing Transaction.${column} column.`);
      }
    }

    for (const indexSql of requiredIndexes) {
      await client.execute(indexSql);
    }

    console.log('SQLite-compatible database schema is present; existing records were preserved.');
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unexpected error.';
  let safeMessage = message.replace(/(?:libsql|https?):\/\/\S+/gi, '[database URL redacted]');
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (authToken) {
    safeMessage = safeMessage.split(authToken).join('[auth token redacted]');
  }

  console.error(`Turso schema setup failed: ${safeMessage}`);
  process.exitCode = 1;
});
