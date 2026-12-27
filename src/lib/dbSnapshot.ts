/* ==========================================================================
   UZU UNION BANK — Database Snapshot Utility
   Takes a point-in-time snapshot of persisted user state for display.
   
   The snapshot captures:
   - User profile (from DB, not cached store) including transferPaused status
   - All accounts with current balances
   - Full transaction history (last 50)
   - Unread notifications
   - Account totals and verification hashes
   - Balance reflection after admin funding
   ========================================================================== */

import { createHash } from 'node:crypto';
import { getPrisma } from './prisma';
import { getCurrencyByCountryCode } from './countries';
import type { DbSnapshot } from '@/types/snapshot';

export type { DbSnapshot } from '@/types/snapshot';

type CurrencyBalances = Record<string, number>;

function sumBalancesByCurrency(accounts: Array<{ currency: string; balance: number }>): CurrencyBalances {
  return accounts.reduce<CurrencyBalances>((totals, account) => {
    totals[account.currency] = (totals[account.currency] || 0) + account.balance;
    return totals;
  }, {});
}

function mergeCurrencyBalances(...groups: CurrencyBalances[]): CurrencyBalances {
  return groups.reduce<CurrencyBalances>((totals, group) => {
    for (const [currency, balance] of Object.entries(group)) {
      totals[currency] = (totals[currency] || 0) + balance;
    }
    return totals;
  }, {});
}

function createVerificationHash(data: unknown): string {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

function userSnapshotHashData(snapshot: Omit<DbSnapshot, 'verificationHash'>) {
  return {
    user: snapshot.user,
    accounts: [...snapshot.accounts].sort((a, b) => a.id.localeCompare(b.id)),
    summary: snapshot.summary,
    recentTransactions: [...snapshot.recentTransactions].sort((a, b) => a.id.localeCompare(b.id)),
    unreadNotifications: snapshot.unreadNotifications,
    health: snapshot.health,
  };
}

/**
 * Take a database snapshot for a user — a point-in-time capture
 * of all user state from the configured database.
 */
export async function takeUserSnapshot(userId: string, homeCurrency?: string): Promise<DbSnapshot> {
  const prisma = await getPrisma();
  const timestamp = new Date().toISOString();

  // Fetch user state without exposing configured crypto addresses or unverified claims.
  const [user, accounts, recentTransactions, unreadCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, email: true, fullName: true, countryCode: true,
        kycStatus: true, transferPaused: true,
        phone: true, dob: true, address: true, occupation: true,
        idNumber: true, createdAt: true,
      },
    }),
    prisma.account.findMany({
      where: { userId },
      orderBy: [{ accountType: 'asc' }, { currency: 'asc' }, { id: 'asc' }],
    }),
    prisma.transaction.findMany({
      where: { initiatedById: userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
      select: {
        id: true, sourceAmount: true, sourceCurrency: true,
        destinationAmount: true, destinationCurrency: true,
        status: true, createdAt: true,
      },
    }),
    prisma.notification.count({
      where: { userId, read: false },
    }),
  ]);

  if (!user) {
    throw new Error('User not found in database');
  }

  const effectiveHomeCurrency = homeCurrency || getCurrencyByCountryCode(user.countryCode);

  // Build account summary
  const checkingAccounts = accounts.filter(a => a.accountType === 'CHECKING');
  const savingsAccounts = accounts.filter(a => a.accountType === 'SAVINGS');

  const summary = {
    checking: {
      count: checkingAccounts.length,
      balancesByCurrency: sumBalancesByCurrency(checkingAccounts.map(a => ({ currency: a.currency, balance: Number(a.balance) }))),
    },
    savings: {
      count: savingsAccounts.length,
      balancesByCurrency: sumBalancesByCurrency(savingsAccounts.map(a => ({ currency: a.currency, balance: Number(a.balance) }))),
    },
    balancesByCurrency: sumBalancesByCurrency(accounts.map(a => ({ currency: a.currency, balance: Number(a.balance) }))),
    homeCurrency: effectiveHomeCurrency,
  };

  const snapshotData = {
    timestamp,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      countryCode: user.countryCode,
      kycStatus: user.kycStatus,
      transferPaused: user.transferPaused,
      phone: user.phone,
      dob: user.dob,
      address: user.address,
      occupation: user.occupation,
      idNumber: user.idNumber,
      createdAt: user.createdAt.toISOString(),
    },
    accounts: accounts.map(a => ({
      id: a.id,
      accountNumber: a.accountNumber,
      accountType: a.accountType,
      currency: a.currency,
      balance: Number(a.balance),
      ledgerLockedBalance: Number(a.ledgerLockedBalance),
      isActive: a.isActive,
    })),
    summary,
    recentTransactions: recentTransactions.map(t => ({
      id: t.id,
      sourceAmount: Number(t.sourceAmount),
      sourceCurrency: t.sourceCurrency,
      destinationAmount: Number(t.destinationAmount),
      destinationCurrency: t.destinationCurrency,
      status: t.status,
      createdAt: t.createdAt.toISOString(),
    })),
    unreadNotifications: unreadCount,
    health: { dbConnected: true },
  } satisfies Omit<DbSnapshot, 'verificationHash'>;

  return {
    ...snapshotData,
    verificationHash: createVerificationHash(userSnapshotHashData(snapshotData)),
  };
}

/**
 * AdminSnapshot — a system-wide view of all users with their accounts and balances.
 * Used by the admin panel to display all registered users from the live DB.
 * Reads directly from the database so new users appear in the next refresh.
 */
export interface AdminSnapshot {
  timestamp: string;
  users: Array<{
    id: string;
    email: string;
    fullName: string;
    countryCode: string;
    kycStatus: string;
    transferPaused: boolean;
    createdAt: string;
    accounts: Array<{
      id: string;
      accountNumber: string;
      accountType: string;
      currency: string;
      balance: number;
      isActive: boolean;
    }>;
    balancesByCurrency: CurrencyBalances;
    checkingBalancesByCurrency: CurrencyBalances;
    savingsBalancesByCurrency: CurrencyBalances;
    notificationCount: number;
  }>;
  stats: {
    totalUsers: number;
    balancesByCurrency: CurrencyBalances;
    checkingBalancesByCurrency: CurrencyBalances;
    savingsBalancesByCurrency: CurrencyBalances;
    pendingTransactions: number;
    settledTransactions: number;
    pendingCryptoClaims: number;
  };
  verificationHash: string;
}

/**
 * Take a system-wide admin snapshot — ALL users with their accounts,
 * balances, and database-wide transaction/deposit counts.
 * This ensures admin always sees every registered user.
 */
export async function takeAdminSnapshot(): Promise<AdminSnapshot> {
  const prisma = await getPrisma();
  const timestamp = new Date().toISOString();

  // Fetch all users with accounts and notification counts in parallel
  const [allUsers, pendingTxCount, settledTxCount, pendingCryptoClaimsCount] = await Promise.all([
    prisma.user.findMany({
      include: {
        accounts: {
          orderBy: [{ accountType: 'asc' }, { currency: 'asc' }, { id: 'asc' }],
          select: {
            id: true, accountNumber: true, accountType: true,
            currency: true, balance: true, isActive: true,
          },
        },
        _count: { select: { notifications: { where: { read: false } } } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
    prisma.transaction.count({
      where: { status: { in: ['INITIATED', 'HASHED', 'MULTISIG_PENDING', 'PENDING_REVIEW'] } },
    }),
    prisma.transaction.count({
      where: { status: 'SETTLED' },
    }),
    prisma.cryptoDeposit.count({
      where: { status: 'PENDING' },
    }),
  ]);

  const users = allUsers.map(u => {
    const accounts = u.accounts.map(a => ({
      id: a.id,
      accountNumber: a.accountNumber,
      accountType: a.accountType,
      currency: a.currency,
      balance: Number(a.balance),
      isActive: a.isActive,
    }));
    const balancesByCurrency = sumBalancesByCurrency(accounts);
    const checkingBalancesByCurrency = sumBalancesByCurrency(accounts.filter(a => a.accountType === 'CHECKING'));
    const savingsBalancesByCurrency = sumBalancesByCurrency(accounts.filter(a => a.accountType === 'SAVINGS'));

    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      countryCode: u.countryCode,
      kycStatus: u.kycStatus,
      transferPaused: u.transferPaused ?? false,
      createdAt: u.createdAt.toISOString(),
      accounts,
      balancesByCurrency,
      checkingBalancesByCurrency,
      savingsBalancesByCurrency,
      notificationCount: u._count.notifications,
    };
  });

  const stats = {
    totalUsers: users.length,
    balancesByCurrency: mergeCurrencyBalances(...users.map(u => u.balancesByCurrency)),
    checkingBalancesByCurrency: mergeCurrencyBalances(...users.map(u => u.checkingBalancesByCurrency)),
    savingsBalancesByCurrency: mergeCurrencyBalances(...users.map(u => u.savingsBalancesByCurrency)),
    pendingTransactions: pendingTxCount,
    settledTransactions: settledTxCount,
    pendingCryptoClaims: pendingCryptoClaimsCount,
  };

  // Generate verification hash
  const verificationHash = createVerificationHash({
    users: users.map(user => ({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      countryCode: user.countryCode,
      kycStatus: user.kycStatus,
      transferPaused: user.transferPaused,
      createdAt: user.createdAt,
      accounts: [...user.accounts].sort((a, b) => a.id.localeCompare(b.id)),
      notificationCount: user.notificationCount,
    })).sort((a, b) => a.id.localeCompare(b.id)),
    stats,
  });

  return { timestamp, users, stats, verificationHash };
}

/**
 * Verify that the snapshot's data is still consistent with the database.
 * Returns true if the verification hash matches a fresh snapshot.
 */
export async function verifySnapshot(snapshot: DbSnapshot): Promise<{
  valid: boolean;
  fresh: DbSnapshot | null;
  discrepancies: string[];
}> {
  try {
    const fresh = await takeUserSnapshot(snapshot.user.id);
    const discrepancies: string[] = [];

    const suppliedContentHash = createVerificationHash(userSnapshotHashData(snapshot));
    if (suppliedContentHash !== snapshot.verificationHash) {
      discrepancies.push('Snapshot data failed its integrity check.');
    }
    if (fresh.verificationHash !== suppliedContentHash) {
      discrepancies.push('Snapshot contents no longer match the current database state.');
      const oldAccounts = new Map(snapshot.accounts.map(account => [account.id, account]));
      const freshAccounts = new Map(fresh.accounts.map(account => [account.id, account]));

      for (const account of fresh.accounts) {
        const oldAccount = oldAccounts.get(account.id);
        if (!oldAccount) {
          discrepancies.push(`Account ${account.currency} (${account.accountType}) was added.`);
        } else if (
          oldAccount.balance !== account.balance ||
          oldAccount.ledgerLockedBalance !== account.ledgerLockedBalance
        ) {
          discrepancies.push(
            `Account ${account.currency} (${account.accountType}) balance changed from ${oldAccount.balance} to ${account.balance}.`
          );
        }
      }
      for (const account of snapshot.accounts) {
        if (!freshAccounts.has(account.id)) {
          discrepancies.push(`Account ${account.currency} (${account.accountType}) was removed.`);
        }
      }
      if (fresh.unreadNotifications !== snapshot.unreadNotifications) {
        discrepancies.push(`Unread notifications changed from ${snapshot.unreadNotifications} to ${fresh.unreadNotifications}.`);
      }
      if (fresh.recentTransactions.length !== snapshot.recentTransactions.length) {
        discrepancies.push(`Recent transaction count changed from ${snapshot.recentTransactions.length} to ${fresh.recentTransactions.length}.`);
      }
    }

    return {
      valid: discrepancies.length === 0,
      fresh,
      discrepancies,
    };
  } catch (err) {
    return {
      valid: false,
      fresh: null,
      discrepancies: [`Verification failed: ${err instanceof Error ? err.message : String(err)}`],
    };
  }
}