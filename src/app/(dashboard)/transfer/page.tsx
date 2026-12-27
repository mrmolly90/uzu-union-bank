'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Globe2, Loader2, Plus, Printer, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { COUNTRIES } from '@/lib/countries';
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
  beneficiaryName: string;
  beneficiaryAddress: string;
  beneficiaryCountry: string;
  destinationBankName: string;
  destinationBankAddress: string;
  destinationBankCountry: string;
  destinationBankSwift: string;
  destinationIban: string;
  paymentPurpose: string;
  sourceAmount: string;
  destinationCurrency: string;
}

interface ReceiptRequest {
  id: string;
  status: string;
  createdAt: string;
  draft: WireDraft;
}

function createDraft(id: string, sourceAccountId = '', currency = 'USD'): WireDraft {
  return {
    id,
    sourceAccountId,
    beneficiaryName: '',
    beneficiaryAddress: '',
    beneficiaryCountry: '',
    destinationBankName: '',
    destinationBankAddress: '',
    destinationBankCountry: '',
    destinationBankSwift: '',
    destinationIban: '',
    paymentPurpose: '',
    sourceAmount: '',
    destinationCurrency: currency,
  };
}

function getRate(rates: ExchangeRatePair[], base: string, quote: string): number | null {
  if (base === quote) return 1;
  const direct = rates.find(rate => rate.base === base && rate.quote === quote);
  if (direct && Number.isFinite(Number(direct.rate)) && Number(direct.rate) > 0) {
    return Number(direct.rate);
  }
  const inverse = rates.find(rate => rate.base === quote && rate.quote === base);
  if (inverse && Number.isFinite(Number(inverse.rate)) && Number(inverse.rate) > 0) {
    return 1 / Number(inverse.rate);
  }
  return null;
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString()} ${currency}`;
  }
}

function countryName(code: string): string {
  return COUNTRIES.find(country => country.code === code)?.name || code;
}

export default function TransferPage() {
  const router = useRouter();
  const { isAuthenticated, hydrated, clearAuth } = useAuthStore();
  const [accounts, setAccounts] = useState<WireAccount[]>([]);
  const [rates, setRates] = useState<ExchangeRatePair[]>([]);
  const [drafts, setDrafts] = useState<WireDraft[]>([createDraft('draft-1')]);
  const [receiptRequests, setReceiptRequests] = useState<ReceiptRequest[]>([]);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
      if (!Array.isArray(data.requests) || data.requests.length !== drafts.length) {
        throw new Error('The server did not confirm every request in this batch.');
      }

      setReceiptRequests(data.requests.map((request: { id: string; status: string; createdAt: string }, index: number) => ({
        ...request,
        draft: drafts[index],
      })));
      setStep(3);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not submit wire transfer requests.');
    } finally {
      setSubmitting(false);
    }
  };

  const startAnotherBatch = () => {
    const firstAccount = accounts[0];
    setDrafts([createDraft(crypto.randomUUID(), firstAccount?.id, firstAccount?.currency || 'USD')]);
    setReceiptRequests([]);
    setAcknowledged(false);
    setError('');
    setStep(1);
  };

  if (!hydrated || loading) {
    return (
      <div className="min-h-screen bg-bybit-bg flex items-center justify-center p-4">
        <Loader2 className="animate-spin text-bybit-yellow" size={28} aria-label="Loading wire transfer form" />
      </div>
    );
  }

  const stepLabels = ['Recipient details', 'Amount & review', 'Request receipt'];

  return (
    <div className="min-h-screen bg-bybit-bg px-4 py-10 text-white">
      <main className="mx-auto w-full max-w-3xl">
        <Card className="p-6 sm:p-8">
          <div className="mb-6 flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500/10">
              <Globe2 size={25} className="text-bybit-yellow" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">International wire request</h1>
              <p className="mt-1 text-sm text-gray-400">
                Enter recipient details, review the request, then save its receipt.
              </p>
            </div>
          </div>

          <ol className="mb-6 grid grid-cols-3 gap-2" aria-label="Wire request steps">
            {stepLabels.map((label, index) => {
              const number = index + 1;
              const current = step === number;
              const complete = step > number;
              return (
                <li key={label} className={`rounded-lg border px-2 py-3 text-center text-xs sm:text-sm ${
                  current ? 'border-bybit-yellow text-bybit-yellow' : complete ? 'border-emerald-500/40 text-emerald-300' : 'border-white/10 text-gray-500'
                }`}>
                  <span className="mr-1 font-bold">{complete ? '✓' : number}.</span>{label}
                </li>
              );
            })}
          </ol>

          {error && <p role="alert" className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
          {notice && <p role="status" className="mb-4 rounded-lg bg-blue-500/10 p-3 text-sm text-blue-200">{notice}</p>}

          {accounts.length === 0 ? (
            <p className="rounded-lg border border-white/10 p-4 text-sm text-gray-400">
              No active source accounts are available for a wire request.
            </p>
          ) : step === 1 ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setError('');
                setStep(2);
              }}
              className="space-y-5"
            >
              {drafts.map((draft, index) => (
                <fieldset key={draft.id} className="space-y-4 rounded-xl border border-white/10 p-4 sm:p-5">
                  <div className="flex items-center justify-between">
                    <legend className="px-1 text-sm font-semibold text-white">Recipient {index + 1}</legend>
                    {drafts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDrafts(current => current.filter(item => item.id !== draft.id))}
                        className="inline-flex items-center gap-1 text-xs text-red-300 hover:text-red-200"
                        aria-label={`Remove recipient ${index + 1}`}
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
                      Beneficiary full legal name
                      <input
                        required
                        minLength={2}
                        maxLength={120}
                        value={draft.beneficiaryName}
                        onChange={event => updateDraft(draft.id, { beneficiaryName: event.target.value })}
                        autoComplete="name"
                        className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                      />
                    </label>
                    <label className="block text-sm text-gray-300">
                      Beneficiary country
                      <select
                        required
                        value={draft.beneficiaryCountry}
                        onChange={event => updateDraft(draft.id, { beneficiaryCountry: event.target.value })}
                        className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                      >
                        <option value="">Select country</option>
                        {COUNTRIES.map(country => <option key={country.code} value={country.code}>{country.name}</option>)}
                      </select>
                    </label>
                  </div>

                  <label className="block text-sm text-gray-300">
                    Beneficiary street address
                    <textarea
                      required
                      minLength={5}
                      maxLength={200}
                      rows={2}
                      value={draft.beneficiaryAddress}
                      onChange={event => updateDraft(draft.id, { beneficiaryAddress: event.target.value })}
                      autoComplete="street-address"
                      className="mt-2 w-full resize-y rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                    />
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm text-gray-300">
                      Beneficiary bank name
                      <input
                        required
                        minLength={2}
                        maxLength={100}
                        value={draft.destinationBankName}
                        onChange={event => updateDraft(draft.id, { destinationBankName: event.target.value })}
                        autoComplete="organization"
                        className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                      />
                    </label>
                    <label className="block text-sm text-gray-300">
                      Bank country
                      <select
                        required
                        value={draft.destinationBankCountry}
                        onChange={event => updateDraft(draft.id, { destinationBankCountry: event.target.value })}
                        className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                      >
                        <option value="">Select country</option>
                        {COUNTRIES.map(country => <option key={country.code} value={country.code}>{country.name}</option>)}
                      </select>
                    </label>
                  </div>

                  <label className="block text-sm text-gray-300">
                    Bank street address
                    <textarea
                      required
                      minLength={5}
                      maxLength={200}
                      rows={2}
                      value={draft.destinationBankAddress}
                      onChange={event => updateDraft(draft.id, { destinationBankAddress: event.target.value })}
                      autoComplete="street-address"
                      className="mt-2 w-full resize-y rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                    />
                  </label>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm text-gray-300">
                      SWIFT / BIC
                      <input
                        required
                        maxLength={100}
                        value={draft.destinationBankSwift}
                        onChange={event => updateDraft(draft.id, { destinationBankSwift: event.target.value })}
                        autoComplete="off"
                        className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                      />
                    </label>
                    <label className="block text-sm text-gray-300">
                      Beneficiary account / IBAN
                      <input
                        required
                        maxLength={100}
                        value={draft.destinationIban}
                        onChange={event => updateDraft(draft.id, { destinationIban: event.target.value })}
                        autoComplete="off"
                        className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white"
                      />
                    </label>
                  </div>

                  <label className="block text-sm text-gray-300">
                    Payment purpose (optional)
                    <input
                      maxLength={140}
                      value={draft.paymentPurpose}
                      onChange={event => updateDraft(draft.id, { paymentPurpose: event.target.value })}
                      placeholder="e.g. Family support or invoice payment"
                      className="mt-2 w-full rounded-lg border border-white/10 bg-bybit-bg px-3 py-3 text-white placeholder:text-gray-600"
                    />
                  </label>
                </fieldset>
              ))}

              <div className="flex flex-col gap-3 sm:flex-row">
                {drafts.length < 10 && (
                  <button
                    type="button"
                    onClick={addDraft}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-gray-200 hover:bg-white/5"
                  >
                    <Plus size={16} /> Add another recipient
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-bybit-yellow px-4 py-3 text-sm font-bold text-bybit-bg hover:brightness-110"
                >
                  Continue to amount and review
                </button>
              </div>
            </form>
          ) : step === 2 ? (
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
                    <legend className="px-1 text-sm font-semibold text-white">Review request {index + 1}</legend>
                    <div className="grid gap-2 rounded-lg bg-white/5 p-3 text-sm sm:grid-cols-2">
                      <p><span className="text-gray-500">From account:</span> {sourceAccount?.accountType} •••• {sourceAccount?.accountNumber.slice(-4)} ({sourceCurrency})</p>
                      <p><span className="text-gray-500">Beneficiary:</span> {draft.beneficiaryName}</p>
                      <p><span className="text-gray-500">Beneficiary country:</span> {countryName(draft.beneficiaryCountry)}</p>
                      <p><span className="text-gray-500">Bank:</span> {draft.destinationBankName}</p>
                      <p><span className="text-gray-500">Bank country:</span> {countryName(draft.destinationBankCountry)}</p>
                      <p className="break-all"><span className="text-gray-500">SWIFT / BIC:</span> {draft.destinationBankSwift}</p>
                      <p className="break-all"><span className="text-gray-500">IBAN / account:</span> {draft.destinationIban}</p>
                      {draft.paymentPurpose && <p className="sm:col-span-2"><span className="text-gray-500">Purpose:</span> {draft.paymentPurpose}</p>}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-sm text-gray-300">
                        Amount from {sourceAccount?.accountType || 'account'} ({sourceCurrency})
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
                      <label className="block text-sm text-gray-300">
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
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-white/10 p-3 text-sm">
                      <span className="text-gray-400">Indicative payout estimate</span>
                      <span className="font-semibold text-white">
                        {estimate === null ? 'No quote available' : formatMoney(estimate, draft.destinationCurrency)}
                      </span>
                    </div>
                  </fieldset>
                );
              })}

              <label className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-gray-300">
                <input
                  required
                  type="checkbox"
                  checked={acknowledged}
                  onChange={event => setAcknowledged(event.target.checked)}
                  className="mt-1 accent-bybit-yellow"
                />
                <span>I confirm these details and authorize submitting this wire request for review.</span>
              </label>

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => { setError(''); setStep(1); }}
                  className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-gray-200 hover:bg-white/5"
                >
                  Back to recipient details
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-bybit-yellow px-4 py-3 text-sm font-bold text-bybit-bg hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting && <Loader2 size={17} className="animate-spin" />}
                  {submitting ? 'Submitting request…' : `Submit ${drafts.length} request${drafts.length === 1 ? '' : 's'} for review`}
                </button>
              </div>
            </form>
          ) : (
            <section aria-labelledby="wire-receipt-title" className="space-y-5">
              <div className="wire-receipt-print rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl">
                <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white">UZU</div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">UZU DIGITAL UNION</p>
                      <h2 id="wire-receipt-title" className="mt-1 text-lg font-bold text-slate-900">International wire request</h2>
                    </div>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Status</p>
                    <p className="text-sm font-bold text-amber-800">Pending review</p>
                  </div>
                </header>

                <div className="space-y-5 pt-5">
                  {receiptRequests.map((request, index) => {
                    const sourceAccount = accounts.find(account => account.id === request.draft.sourceAccountId);
                    const rate = getRate(rates, sourceAccount?.currency || '', request.draft.destinationCurrency);
                    const destinationEstimate = rate
                      ? Number(request.draft.sourceAmount) * rate
                      : Number.NaN;
                    return (
                      <article key={request.id} className="space-y-4 print:break-inside-avoid">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Request reference</p>
                            <p className="break-all font-mono text-sm font-semibold text-slate-900">UZU-WR-{request.id}</p>
                          </div>
                          <p className="text-xs text-slate-500">{new Date(request.createdAt).toLocaleString()}</p>
                        </div>

                        <div className="grid gap-x-8 gap-y-3 border-y border-slate-200 py-4 text-sm sm:grid-cols-2">
                          <div><p className="text-xs text-slate-500">From account</p><p className="mt-1 font-medium">{sourceAccount?.accountType} •••• {sourceAccount?.accountNumber.slice(-4)} ({sourceAccount?.currency})</p></div>
                          <div><p className="text-xs text-slate-500">Beneficiary</p><p className="mt-1 font-medium">{request.draft.beneficiaryName}</p></div>
                          <div><p className="text-xs text-slate-500">Beneficiary address</p><p className="mt-1 font-medium">{request.draft.beneficiaryAddress}, {countryName(request.draft.beneficiaryCountry)}</p></div>
                          <div><p className="text-xs text-slate-500">Bank</p><p className="mt-1 font-medium">{request.draft.destinationBankName}</p></div>
                          <div><p className="text-xs text-slate-500">Bank address</p><p className="mt-1 font-medium">{request.draft.destinationBankAddress}, {countryName(request.draft.destinationBankCountry)}</p></div>
                          <div><p className="text-xs text-slate-500">SWIFT / BIC</p><p className="mt-1 break-all font-mono font-medium">{request.draft.destinationBankSwift}</p></div>
                          <div className="sm:col-span-2"><p className="text-xs text-slate-500">Beneficiary account / IBAN</p><p className="mt-1 break-all font-mono font-medium">{request.draft.destinationIban}</p></div>
                          {request.draft.paymentPurpose && <div className="sm:col-span-2"><p className="text-xs text-slate-500">Payment purpose</p><p className="mt-1 font-medium">{request.draft.paymentPurpose}</p></div>}
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="rounded-lg bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Requested amount</p>
                            <p className="mt-1 text-base font-bold text-slate-900">
                              {formatMoney(Number(request.draft.sourceAmount), sourceAccount?.currency || request.draft.destinationCurrency)}
                            </p>
                          </div>
                          <div className="rounded-lg bg-slate-50 p-3">
                            <p className="text-xs text-slate-500">Indicative payout amount</p>
                            <p className="mt-1 text-base font-bold text-slate-900">
                              {Number.isFinite(destinationEstimate)
                                ? formatMoney(destinationEstimate, request.draft.destinationCurrency)
                                : 'Quote unavailable'}
                            </p>
                          </div>
                        </div>
                        {index < receiptRequests.length - 1 && <hr className="border-slate-200" />}
                      </article>
                    );
                  })}
                </div>

                <footer className="mt-5 border-t border-slate-200 pt-4 text-xs text-slate-500">
                  Request recorded successfully. Current status: Pending review.
                </footer>
              </div>

              <div className="no-print flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-gray-200 hover:bg-white/5"
                >
                  <Printer size={16} /> Print receipt
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/dashboard')}
                  className="flex-1 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-gray-200 hover:bg-white/5"
                >
                  Return to dashboard
                </button>
                <button
                  type="button"
                  onClick={startAnotherBatch}
                  className="flex-1 rounded-xl bg-bybit-yellow px-4 py-3 text-sm font-bold text-bybit-bg hover:brightness-110"
                >
                  Create another request
                </button>
              </div>
            </section>
          )}

          {step !== 3 && (
            <button
              type="button"
              onClick={() => router.push('/dashboard')}
              className="mt-6 text-sm text-gray-400 hover:text-white"
            >
              Return to dashboard
            </button>
          )}
        </Card>
      </main>
    </div>
  );
}
