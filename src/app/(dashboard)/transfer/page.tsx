'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Loader2, Plus, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { useAuthStore } from '@/store/auth';
import type { ExchangeRatePair } from '@/types';

interface WireAccount {
  id: string;
  currency: string;
  balance: number | string;
  accountNumber: string;
  accountType: string;
  isActive: boolean;
}

interface WireDraft {
  id: string;
  sourceAccountId: string;
  destinationBankName: string;
  destinationBankSwift: string;
  destinationIban: string;
  sourceAmount: string;
  destinationCurrency: string;
}

function createDraft(id: string, sourceAccountId = '', currency = 'USD'): WireDraft {
  return {
    id,
    sourceAccountId,
    destinationBankName: '',
    destinationBankSwift: '',
    destinationIban: '',
    sourceAmount: '',
    destinationCurrency: currency,
  };
}

function getRate(rates: ExchangeRatePair[], base: string, quote: string): number | null {
  if (base === quote) return 1;
  const direct = rates.find(rate => rate.base === base && rate.quote === quote);
  if (direct && Number(direct.rate) > 0) return Number(direct.rate);
  const inverse = rates.find(rate => rate.base === quote && rate.quote === base);
  if (inverse && Number(inverse.rate) > 0) return 1 / Number(inverse.rate);
  return null;
}

export default function TransferPage() {
  const router = useRouter();
  const { isAuthenticated, hydrated, clearAuth } = useAuthStore();
  const [accounts, setAccounts] = useState<WireAccount[]>([]);
  const [rates, setRates] = useState<ExchangeRatePair[]>([]);
  const [drafts, setDrafts] = useState<WireDraft[]>([createDraft('draft-1')]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!hydrated) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }

    const token = useAuthStore.getState().tokens?.accessToken;
    if (!token) {
      router.replace('/login');
      return;
    }

    let cancelled = false;
    async function loadFormData() {
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [accountsResponse, ratesResponse] = await Promise.all([
          fetch('/api/accounts', { headers }),
          fetch('/api/rates'),
        ]);

        if (accountsResponse.status === 401) {
          clearAuth();
          router.replace('/login');
          return;
        }
        if (!accountsResponse.ok) {
          throw new Error(`Could not load accounts (HTTP ${accountsResponse.status}).`);
        }

        const loadedAccounts: WireAccount[] = await accountsResponse.json();
        if (cancelled) return;
        const activeAccounts = loadedAccounts.filter(account => account.isActive);
        setAccounts(activeAccounts);
        setDrafts([createDraft('draft-1', activeAccounts[0]?.id, activeAccounts[0]?.currency || 'USD')]);

        if (ratesResponse.ok) {
          setRates(await ratesResponse.json());
        } else {
          setNotice('Exchange rate quotes are unavailable. You can still request a wire in your source account currency.');
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load wire transfer details.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadFormData();
    return () => { cancelled = true; };
  }, [clearAuth, hydrated, isAuthenticated, router]);

  const updateDraft = (id: string, update: Partial<WireDraft>) => {
    setDrafts(current => current.map(draft => draft.id === id ? { ...draft, ...update } : draft));
  };

  const addDraft = () => {
    const firstAccount = accounts[0];
    setDrafts(current => [
      ...current,
      createDraft(crypto.randomUUID(), firstAccount?.id, firstAccount?.currency || 'USD'),
    ]);
  };

  const submitRequests = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const token = useAuthStore.getState().tokens?.accessToken;
    if (!token || submitting) return;

    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/transactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          requests: drafts.map(({ id, sourceAmount, ...request }) => ({
            ...request,
            sourceAmount: Number(sourceAmount),
          })),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        clearAuth();
        router.replace('/login');
        return;
      }
      if (!response.ok) {
        throw new Error(data.error || `Could not submit requests (HTTP ${response.status}).`);
      }

      const submittedCount = Array.isArray(data.requests) ? data.requests.length : drafts.length;
      setSuccess(`${submittedCount} wire transfer request${submittedCount === 1 ? '' : 's'} submitted for review. No funds were debited or reserved.`);
      setDrafts([createDraft(crypto.randomUUID(), accounts[0]?.id, accounts[0]?.currency || 'USD')]);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not submit wire transfer requests.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!hydrated || loading) {
    return (
      <div className="min-h-screen bg-bybit-bg flex items-center justify-center p-4">
        <Loader2 className="animate-spin text-bybit-yellow" size={28} aria-label="Loading wire transfer form" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bybit-bg px-4 py-10 text-white">
      <main className="mx-auto w-full max-w-3xl">
        <Card className="p-6 sm:p-8">
          <div className="mb-6 flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/10">
              <AlertCircle size={25} className="text-amber-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Wire transfer requests</h1>
              <p className="mt-1 text-sm text-gray-400">
                Submit one or more requests together for admin review.
              </p>
            </div>
          </div>

          <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
            Requests remain pending until reviewed. This form does not send money or debit or reserve funds.
            Amounts and exchange rates are estimates only; no external payment processor is connected.
          </div>

          {error && <p role="alert" className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
          {notice && <p role="status" className="mb-4 rounded-lg bg-blue-500/10 p-3 text-sm text-blue-200">{notice}</p>}
          {success && <p role="status" className="mb-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-200">{success}</p>}

          {accounts.length === 0 ? (
            <p className="rounded-lg border border-white/10 p-4 text-sm text-gray-400">
              No active source accounts are available for a wire request.
            </p>
          ) : (
            <form onSubmit={submitRequests} className="space-y-5">
              {drafts.map((draft, index) => {
                const sourceAccount = accounts.find(account => account.id === draft.sourceAccountId);
                const sourceCurrency = sourceAccount?.currency || '';
                const destinationCurrencies = [...new Set([
                  sourceCurrency,
                  ...rates.flatMap(rate => rate.base === sourceCurrency
                    ? [rate.quote]
                    : rate.quote === sourceCurrency ? [rate.base] : []),
                ].filter(Boolean))].sort();
                const rate = getRate(rates, sourceCurrency, draft.destinationCurrency);
                const amount = Number(draft.sourceAmount);
                const estimate = rate && Number.isFinite(amount) && amount > 0 ? amount * rate : null;

                return (
                  <fieldset key={draft.id} className="space-y-4 rounded-xl border border-white/10 p-4 sm:p-5">
                    <div className="flex items-center justify-between">
                      <legend className="px-1 text-sm font-semibold text-white">Request {index + 1}</legend>
                      {drafts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDrafts(current => current.filter(item => item.id !== draft.id))}
                          className="inline-flex items-center gap-1 text-xs text-red-300 hover:text-red-200"
                          aria-label={`Remove request ${index + 1}`}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      )}
                    </div>

                    <label className="block text-sm text-gray-300">
                      From account
                      <select
                        required
                        value={draft.sourceAccountId}
                        onChange={event => {
                          const account = accounts.find(item => item.id === event.target.value);
                          updateDraft(draft.id, {
                            sourceAccountId: event.target.value,
                            destinationCurrency: account?.currency || 'USD',
                          });
                        }}
                        className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                      >
                        {accounts.map(account => (
                          <option key={account.id} value={account.id}>
                            {account.accountType} •••• {account.accountNumber.slice(-4)} — {account.currency}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-sm text-gray-300">
                        Beneficiary bank
                        <input
                          value={draft.destinationBankName}
                          onChange={event => updateDraft(draft.id, { destinationBankName: event.target.value })}
                          maxLength={100}
                          placeholder="Bank name"
                          className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white placeholder:text-gray-600"
                        />
                      </label>
                      <label className="block text-sm text-gray-300">
                        SWIFT / BIC
                        <input
                          required
                          value={draft.destinationBankSwift}
                          onChange={event => updateDraft(draft.id, { destinationBankSwift: event.target.value })}
                          maxLength={100}
                          placeholder="Bank identifier"
                          className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white placeholder:text-gray-600"
                        />
                      </label>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-sm text-gray-300">
                        Beneficiary account / IBAN
                        <input
                          required
                          value={draft.destinationIban}
                          onChange={event => updateDraft(draft.id, { destinationIban: event.target.value })}
                          maxLength={100}
                          placeholder="Account number or IBAN"
                          className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white placeholder:text-gray-600"
                        />
                      </label>
                      <label className="block text-sm text-gray-300">
                        Amount
                        <input
                          required
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={draft.sourceAmount}
                          onChange={event => updateDraft(draft.id, { sourceAmount: event.target.value })}
                          placeholder="0.00"
                          className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white placeholder:text-gray-600"
                        />
                      </label>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <label className="block flex-1 text-sm text-gray-300">
                        Requested payout currency
                        <select
                          required
                          value={draft.destinationCurrency}
                          onChange={event => updateDraft(draft.id, { destinationCurrency: event.target.value })}
                          className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                        >
                          {destinationCurrencies.map(currency => <option key={currency} value={currency}>{currency}</option>)}
                        </select>
                      </label>
                      <div className="flex min-h-11 items-center gap-2 text-sm text-gray-400">
                        <ArrowRight size={16} />
                        {estimate === null
                          ? 'No quote available'
                          : new Intl.NumberFormat(undefined, {
                            style: 'currency',
                            currency: draft.destinationCurrency,
                            maximumFractionDigits: 2,
                          }).format(estimate)}
                        {estimate !== null && <span className="text-xs">(estimate)</span>}
                      </div>
                    </div>
                  </fieldset>
                );
              })}

              <div className="flex flex-col gap-3 sm:flex-row">
                {drafts.length < 10 && (
                  <button
                    type="button"
                    onClick={addDraft}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-gray-200 hover:bg-white/5"
                  >
                    <Plus size={16} /> Add another request
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-bybit-yellow px-4 py-3 text-sm font-bold text-bybit-bg hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? <Loader2 size={17} className="animate-spin" /> : null}
                  {submitting ? 'Submitting requests…' : `Submit ${drafts.length} request${drafts.length === 1 ? '' : 's'} for review`}
                </button>
              </div>
              <p className="text-xs text-gray-500">You can submit up to 10 separate requests in one batch. No funds are moved.</p>
            </form>
          )}

          <button
            type="button"
            onClick={() => router.push('/dashboard')}
            className="mt-6 text-sm text-gray-400 hover:text-white"
          >
            Return to dashboard
          </button>
        </Card>
      </main>
    </div>
  );
}
