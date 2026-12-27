import { createClient } from '@libsql/client/http';

async function main(): Promise<void> {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (!url || (!url.startsWith('libsql://') && !url.startsWith('https://'))) {
    throw new Error('TURSO_DATABASE_URL must point to a remote Turso database.');
  }
  if (!authToken) {
    throw new Error('TURSO_AUTH_TOKEN must be configured for the remote database.');
  }

  const client = createClient({ url, authToken });
  try {
    const result = await client.execute('SELECT 1 AS connected');
    if (Number(result.rows[0]?.connected) !== 1) {
      throw new Error('Turso connection check returned an unexpected result.');
    }
    const transactionColumns = await client.execute('PRAGMA table_info("Transaction")');
    const availableColumns = new Set(transactionColumns.rows.map(row => String(row.name)));
    const requiredColumns = [
      'beneficiaryName',
      'beneficiaryAddress',
      'beneficiaryCountry',
      'destinationBankAddress',
      'destinationBankCountry',
      'paymentPurpose',
    ];
    const missingColumns = requiredColumns.filter(column => !availableColumns.has(column));
    if (missingColumns.length > 0) {
      throw new Error(`Transaction schema is missing required wire-detail columns: ${missingColumns.join(', ')}.`);
    }
    console.log('Turso connection and wire request schema check passed.');
  } finally {
    client.close();
  }
}

main().catch((error: unknown) => {
  let message = error instanceof Error ? error.message : 'Unexpected Turso connection error.';
  for (const secret of [process.env.TURSO_DATABASE_URL, process.env.TURSO_AUTH_TOKEN]) {
    if (secret) message = message.split(secret).join('[redacted]');
  }
  console.error(`Turso connection check failed: ${message}`);
  process.exitCode = 1;
});
