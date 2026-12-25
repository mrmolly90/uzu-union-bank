import { CURRENCY_SYMBOLS } from '@/lib/countries';

/**
 * Strip everything that is not a digit and return the last 16 digits.
 * Supports both plain account numbers and legacy prefixed values.
 */
export function to16Digits(value?: string | null): string {
  if (!value) return '';
  return String(value).replace(/\D/g, '').slice(-16);
}

export function formatIbanDisplay(value?: string | null): string {
  return to16Digits(value) || '****';
}

export function formatIbanShort(value?: string | null): string {
  const digits = to16Digits(value);
  return digits ? `****${digits.slice(-4)}` : '****';
}

export function formatExactAmount(
  amount: number | string | null | undefined,
  currency: string
): string {
  const numeric = Number(amount);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const symbol = CURRENCY_SYMBOLS[currency];
  return symbol ? `${symbol}${formatted} ${currency}` : `${formatted} ${currency}`;
}
