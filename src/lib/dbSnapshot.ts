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

import { getPrisma } from './prisma';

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

export interface DbSnapshot {
  /** ISO timestamp when the snapshot was taken */
  timestamp: string;
  /** User profile data directly from DB */
  user: {
    id: string;
    email: string;
    fullName: string;
    countryCode: string;
    kycStatus: string;
    transferPaused: boolean;
    phone: string | null;
    dob: string | null;
    address: string | null;
    occupation: string | null;
    idNumber: string | null;
    createdAt: string;
  };
  /** All accounts with current balances */
  accounts: Array<{
    id: string;
    accountNumber: string;
    accountType: string;
    currency: string;
    balance: number;
    ledgerLockedBalance: number;
    isActive: boolean;
  }>;
  /** Account summary by type */
  summary: {
    checking: { count: number; balancesByCurrency: CurrencyBalances };
    savings: { count: number; balancesByCurrency: CurrencyBalances };
    balancesByCurrency: CurrencyBalances;
    homeCurrency: string;
  };
  /** Full transaction history (last 50) */
  recentTransactions: Array<{
    id: string;
    sourceAmount: number;
    sourceCurrency: string;
    destinationAmount: number;
    destinationCurrency: string;
    status: string;
    createdAt: string;
  }>;
  /** Unread notifications count */
  unreadNotifications: number;
  /** Verification hash for data integrity */
  verificationHash: string;
  /** System health indicators */
  health: {
    dbConnected: boolean;
  };
}

/**
 * Take a database snapshot for a user — a point-in-time capture
 * of all user state from the database, bypassing any cached/stale store data.
 * This is the "unsnapshot" mechanism that displays live DB state.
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
      orderBy: [{ accountType: 'asc' }, { currency: 'asc' }],
    }),
    prisma.transaction.findMany({
      where: { initiatedById: userId },
      orderBy: { createdAt: 'desc' },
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

  const effectiveHomeCurrency = homeCurrency || 'USD';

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

  // Generate verification hash from data
  const rawForHash = [
    userId,
    accounts.map(a => `${a.id}:${a.balance}:${a.currency}`).join('|'),
    recentTransactions.length,
    unreadCount,
    timestamp,
  ].join('::');

  // Simple SHA-256 hash using Web Crypto via Node
  const { createHash } = await import('crypto');
  const verificationHash = createHash('sha256').update(rawForHash).digest('hex').slice(0, 16);

  return {
    timestamp,
    user: {
      ...user,
      transferPaused: user.transferPaused ?? false,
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
    verificationHash,
    health: {
      dbConnected: true,
    },
  };
}

/**
 * AdminSnapshot — a system-wide view of all users with their accounts and balances.
 * Used by the admin panel to display all registered users from the live DB.
 * This is the "unsnapshot" mechanism for admin: reads directly from DB,
 * bypassing any cached data, so new users appear instantly.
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
 * balances, and stats. Reads directly from DB for instant verification.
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
          select: {
            id: true, accountNumber: true, accountType: true,
            currency: true, balance: true, isActive: true,
          },
        },
        _count: { select: { notifications: { where: { read: false } } } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.transaction.count({
      where: { status: { in: ['INITIATED', 'HASHED', 'MULTISIG_PENDING'] } },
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
  const { createHash } = await import('crypto');
  const rawForHash = [
    users.length,
    users.map(u => `${u.id}:${JSON.stringify(u.balancesByCurrency)}`).join('|'),
    timestamp,
  ].join('::');
  const verificationHash = createHash('sha256').update(rawForHash).digest('hex').slice(0, 16);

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
    const fresh = await takeUserSnapshot(snapshot.user.id, snapshot.summary.homeCurrency);
    const discrepancies: string[] = [];

    // Compare key values
    if (fresh.verificationHash !== snapshot.verificationHash) {
      // Check specific fields for discrepancies
      for (const account of fresh.accounts) {
        const oldAccount = snapshot.accounts.find(a => a.id === account.id);
        if (oldAccount && oldAccount.balance !== account.balance) {
          discrepancies.push(
            `Account ${account.currency}(${account.accountType}): balance changed from ${oldAccount.balance} to ${account.balance}`
          );
        }
      }
      if (fresh.unreadNotifications !== snapshot.unreadNotifications) {
        discrepancies.push(
          `Notifications: ${snapshot.unreadNotifications} → ${fresh.unreadNotifications}`
        );
      }
      if (fresh.recentTransactions.length !== snapshot.recentTransactions.length) {
        discrepancies.push(
          `Transactions: ${snapshot.recentTransactions.length} → ${fresh.recentTransactions.length}`
        );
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