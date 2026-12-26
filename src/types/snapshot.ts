import { z } from 'zod';

const CurrencyBalancesSchema = z.record(z.string(), z.number());

export const DbSnapshotSchema = z.object({
  timestamp: z.string(),
  user: z.object({
    id: z.string(),
    email: z.string(),
    fullName: z.string(),
    countryCode: z.string(),
    kycStatus: z.string(),
    transferPaused: z.boolean(),
    phone: z.string().nullable(),
    dob: z.string().nullable(),
    address: z.string().nullable(),
    occupation: z.string().nullable(),
    idNumber: z.string().nullable(),
    createdAt: z.string(),
  }),
  accounts: z.array(z.object({
    id: z.string(),
    accountNumber: z.string(),
    accountType: z.string(),
    currency: z.string(),
    balance: z.number(),
    ledgerLockedBalance: z.number(),
    isActive: z.boolean(),
  })),
  summary: z.object({
    checking: z.object({ count: z.number(), balancesByCurrency: CurrencyBalancesSchema }),
    savings: z.object({ count: z.number(), balancesByCurrency: CurrencyBalancesSchema }),
    balancesByCurrency: CurrencyBalancesSchema,
    homeCurrency: z.string(),
  }),
  recentTransactions: z.array(z.object({
    id: z.string(),
    sourceAmount: z.number(),
    sourceCurrency: z.string(),
    destinationAmount: z.number(),
    destinationCurrency: z.string(),
    status: z.string(),
    createdAt: z.string(),
  })),
  unreadNotifications: z.number(),
  verificationHash: z.string(),
  health: z.object({ dbConnected: z.boolean() }),
});

export type DbSnapshot = z.infer<typeof DbSnapshotSchema>;
