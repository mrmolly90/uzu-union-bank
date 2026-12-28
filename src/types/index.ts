export type KycStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type TransactionStatus =
  | 'PENDING_REVIEW'
  | 'INITIATED'
  | 'HASHED'
  | 'MULTISIG_PENDING'
  | 'CLEARED'
  | 'SETTLED'
  | 'FAILED'
  | 'REJECTED'
  | 'REVERSED';

export type Currency = string;

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  countryCode: string;
  kycStatus: KycStatus;
  transferPaused?: boolean;
  phone?: string;
  dob?: string;
  address?: string;
  occupation?: string;
  createdAt: string;
}

export interface AccountBalance {
  id: string;
  currency: Currency;
  balance: number;
  ledgerLockedBalance: number;
  accountNumber: string;
  accountType?: string;
}

export interface TransactionRecord {
  id: string;
  sourceAccountId: string;
  destinationBankSwift: string;
  destinationIban: string;
  destinationBankName?: string;
  beneficiaryName?: string;
  beneficiaryAddress?: string;
  beneficiaryCountry?: string;
  destinationBankAddress?: string;
  destinationBankCountry?: string;
  paymentPurpose?: string;
  sourceAmount: number;
  sourceCurrency: Currency;
  destinationAmount: number;
  destinationCurrency: Currency;
  exchangeRate: number;
  status: TransactionStatus;
  blockchainTxHash: string | null;
  createdAt: string;
}

export interface ExchangeRatePair {
  base: Currency;
  quote: Currency;
  rate: number;
  bid: number;
  ask: number;
  updatedAt?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** Re-export DbSnapshot type for use across the app */
export type { DbSnapshot } from './snapshot';