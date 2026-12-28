'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Users, Wallet, ArrowUpRight, ArrowDownLeft, Bell, LogOut, Search, X, Check, AlertTriangle, DollarSign, RefreshCw, Send, Clock, FileText, BarChart3, Activity, UserCheck, TrendingUp, Globe, Building2, Ban, ToggleLeft, ToggleRight, RotateCcw, Bitcoin, Copy, ExternalLink, Edit3, Plus, Trash2, Loader2 } from 'lucide-react';

// Simple country→currency lookup for admin panel
const COUNTRY_CURRENCY: Record<string, string> = {
  US: 'USD', GB: 'GBP', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR',
  JP: 'JPY', CH: 'CHF', SG: 'SGD', AE: 'AED', NG: 'NGN', ZA: 'ZAR',
  KR: 'KRW', IN: 'INR', BR: 'BRL', CN: 'CNY', CA: 'CAD', AU: 'AUD',
  MX: 'MXN', RU: 'RUB', TR: 'TRY', AR: 'ARS', EG: 'EGP', KE: 'KES',
  GH: 'GHS', MA: 'MAD', TN: 'TND', DZ: 'DZD', PK: 'PKR', BD: 'BDT',
  LK: 'LKR', NP: 'NPR', AF: 'AFN', IQ: 'IQD', SA: 'SAR', QA: 'QAR',
  KW: 'KWD', OM: 'OMR', BH: 'BHD', JO: 'JOD', LB: 'LBP', IL: 'ILS',
  HK: 'HKD', TW: 'TWD', TH: 'THB', VN: 'VND', ID: 'IDR', MY: 'MYR',
  PH: 'PHP', NZ: 'NZD', NO: 'NOK', SE: 'SEK', DK: 'DKK', PL: 'PLN',
  CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'BGN', HR: 'HRK', IS: 'ISK',
  UA: 'UAH', ET: 'ETB', TZ: 'TZS', UG: 'UGX', ZM: 'ZMW', AO: 'AOA',
  VE: 'VES', UY: 'UYU', PE: 'PEN', CO: 'COP', CL: 'CLP',
};
function getCurrencyByCountryCode(code: string): string { return COUNTRY_CURRENCY[code] || 'USD'; }

interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  countryCode: string;
  kycStatus: string;
  transferPaused?: boolean;
  createdAt: string;
  accounts: { id: string; currency: string; balance: number | string; accountNumber: string; accountType: string; isActive: boolean }[];
  notifications?: any[];
  notificationCount?: number;
}

interface AdminTransaction {
  id: string;
  sourceAccountId: string;
  destinationBankSwift: string;
  destinationBankName: string;
  destinationIban: string;
  beneficiaryName: string;
  beneficiaryAddress: string;
  beneficiaryCountry: string;
  destinationBankAddress: string;
  destinationBankCountry: string;
  paymentPurpose: string;
  sourceAmount: number;
  sourceCurrency: string;
  destinationAmount: number;
  destinationCurrency: string;
  exchangeRate: number;
  fee: number;
  status: string;
  failureReason: string | null;
  createdAt: string;
  initiatedBy: { id: string; fullName: string; email: string };
  sourceAccount: { accountNumber: string; accountType: string };
}

interface AdminSnapshotStats {
  totalUsers: number;
  balancesByCurrency: Record<string, number>;
  checkingBalancesByCurrency: Record<string, number>;
  savingsBalancesByCurrency: Record<string, number>;
  pendingTransactions: number;
  settledTransactions: number;
  pendingCryptoClaims: number;
}

interface AdminExchangeRate {
  base: string;
  quote: string;
  rate: number;
  bid: number;
  ask: number;
  updatedAt: string;
}

function isInternalLedgerTransaction(tx: AdminTransaction): boolean {
  return ['INTERNAL', 'ACCOUNT-CREDIT', 'UZUADMIN', 'UZU-DOMESTIC'].includes(tx.destinationBankSwift);
}

function getAdminTransactionDestination(tx: AdminTransaction): string {
  if (tx.destinationBankName) return tx.destinationBankName;
  if (tx.destinationBankSwift === 'UZUADMIN') return 'Internal Account Adjustment';
  return tx.destinationBankSwift;
}

function formatCurrencyAmount(amount: number | string, currency: string): string {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) return `— ${currency}`;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(numericAmount);
  } catch {
    return `${numericAmount.toLocaleString()} ${currency}`;
  }
}

function formatAccountBalances(accounts: AdminUser['accounts']): string {
  const totals: Record<string, number> = {};
  for (const account of accounts) {
    const balance = Number(account.balance);
    if (Number.isFinite(balance)) {
      totals[account.currency] = (totals[account.currency] || 0) + balance;
    }
  }
  return Object.keys(totals)
    .map(currency => formatCurrencyAmount(totals[currency], currency))
    .join(' · ') || 'No balances';
}

export default function AdminPanelPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<any>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [transactions, setTransactions] = useState<AdminTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState('');
  const [operationError, setOperationError] = useState('');
  const [operationSuccess, setOperationSuccess] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [txForm, setTxForm] = useState({ userId: '', type: 'credit', amount: '', currency: 'USD', description: '', accountType: 'CHECKING' });
  const [txLoading, setTxLoading] = useState(false);
  const [txSuccess, setTxSuccess] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusLoading, setStatusLoading] = useState<string | null>(null);
  const [accountLoading, setAccountLoading] = useState<string | null>(null);
  const [txSearch, setTxSearch] = useState('');
  const [exchangeRates, setExchangeRates] = useState<AdminExchangeRate[]>([]);
  const [exchangeRatesError, setExchangeRatesError] = useState('');
  const snapshotRequestId = useRef(0);

  // Crypto Control State — Extended with more assets
  const [cryptoAddresses, setCryptoAddresses] = useState<any[]>([]);
  const [cryptoForm, setCryptoForm] = useState({ symbol: '', name: '', network: '', address: '', minDeposit: '' });
  const [cryptoLoading, setCryptoLoading] = useState(false);
  const [cryptoSuccess, setCryptoSuccess] = useState('');
  const [editingCrypto, setEditingCrypto] = useState<string | null>(null);
  const [copiedCrypto, setCopiedCrypto] = useState<string | null>(null);
  const [cryptoSymbolFilter, setCryptoSymbolFilter] = useState('');

  // Snapshot verification timestamp
  const [snapshotTime, setSnapshotTime] = useState<string>('');
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotError, setSnapshotError] = useState('');
  const [snapshotStats, setSnapshotStats] = useState<AdminSnapshotStats | null>(null);

  // Crypto deposit requests are visible for review only. Chain verification is unavailable.
  const [cryptoDeposits, setCryptoDeposits] = useState<any[]>([]);

  const CRYPTO_PRESETS = [
    { symbol: 'BTC', name: 'Bitcoin', network: 'Bitcoin', minDeposit: '0.001 BTC' },
    { symbol: 'ETH', name: 'Ethereum', network: 'Ethereum (ERC-20)', minDeposit: '0.01 ETH' },
    { symbol: 'USDC', name: 'USD Coin', network: 'Ethereum (ERC-20)', minDeposit: '10 USDC' },
    { symbol: 'USDT', name: 'Tether', network: 'Ethereum (ERC-20)', minDeposit: '10 USDT' },
    { symbol: 'SOL', name: 'Solana', network: 'Solana', minDeposit: '0.1 SOL' },
    { symbol: 'BNB', name: 'BNB', network: 'BSC (BEP-20)', minDeposit: '0.05 BNB' },
    { symbol: 'XRP', name: 'Ripple', network: 'XRP Ledger', minDeposit: '10 XRP' },
    { symbol: 'ADA', name: 'Cardano', network: 'Cardano', minDeposit: '5 ADA' },
    { symbol: 'DOGE', name: 'Dogecoin', network: 'Dogecoin', minDeposit: '50 DOGE' },
    { symbol: 'DOT', name: 'Polkadot', network: 'Polkadot', minDeposit: '1 DOT' },
    { symbol: 'AVAX', name: 'Avalanche', network: 'Avalanche C-Chain', minDeposit: '0.5 AVAX' },
    { symbol: 'MATIC', name: 'Polygon', network: 'Polygon', minDeposit: '10 MATIC' },
    { symbol: 'LINK', name: 'Chainlink', network: 'Ethereum (ERC-20)', minDeposit: '5 LINK' },
    { symbol: 'UNI', name: 'Uniswap', network: 'Ethereum (ERC-20)', minDeposit: '5 UNI' },
    { symbol: 'ATOM', name: 'Cosmos', network: 'Cosmos', minDeposit: '1 ATOM' },
    { symbol: 'LTC', name: 'Litecoin', network: 'Litecoin', minDeposit: '0.1 LTC' },
    { symbol: 'XLM', name: 'Stellar', network: 'Stellar', minDeposit: '50 XLM' },
    { symbol: 'XMR', name: 'Monero', network: 'Monero', minDeposit: '0.05 XMR' },
    { symbol: 'EOS', name: 'EOS', network: 'EOS', minDeposit: '5 EOS' },
    { symbol: 'TRX', name: 'TRON', network: 'TRON (TRC-20)', minDeposit: '100 TRX' },
    { symbol: 'XTZ', name: 'Tezos', network: 'Tezos', minDeposit: '1 XTZ' },
    { symbol: 'VET', name: 'VeChain', network: 'VeChain', minDeposit: '100 VET' },
    { symbol: 'FIL', name: 'Filecoin', network: 'Filecoin', minDeposit: '0.5 FIL' },
    { symbol: 'THETA', name: 'Theta Network', network: 'Theta', minDeposit: '5 THETA' },
    { symbol: 'AAVE', name: 'Aave', network: 'Ethereum (ERC-20)', minDeposit: '0.1 AAVE' },
    { symbol: 'MKR', name: 'Maker', network: 'Ethereum (ERC-20)', minDeposit: '0.01 MKR' },
    { symbol: 'COMP', name: 'Compound', network: 'Ethereum (ERC-20)', minDeposit: '0.1 COMP' },
    { symbol: 'SUSHI', name: 'SushiSwap', network: 'Ethereum (ERC-20)', minDeposit: '5 SUSHI' },
    { symbol: 'CRO', name: 'Cronos', network: 'Cronos', minDeposit: '50 CRO' },
    { symbol: 'NEAR', name: 'NEAR Protocol', network: 'NEAR', minDeposit: '1 NEAR' },
    { symbol: 'HBAR', name: 'Hedera', network: 'Hedera', minDeposit: '50 HBAR' },
    { symbol: 'ALGO', name: 'Algorand', network: 'Algorand', minDeposit: '10 ALGO' },
    { symbol: 'ICP', name: 'Internet Computer', network: 'ICP', minDeposit: '0.5 ICP' },
    { symbol: 'FET', name: 'Fetch.ai', network: 'Fetch.ai', minDeposit: '10 FET' },
    { symbol: 'RNDR', name: 'Render', network: 'Solana', minDeposit: '1 RNDR' },
    { symbol: 'IMX', name: 'Immutable', network: 'Ethereum (ERC-20)', minDeposit: '5 IMX' },
    { symbol: 'GALA', name: 'GALA', network: 'Ethereum (ERC-20)', minDeposit: '100 GALA' },
    { symbol: 'MANA', name: 'Decentraland', network: 'Ethereum (ERC-20)', minDeposit: '10 MANA' },
    { symbol: 'SAND', name: 'The Sandbox', network: 'Ethereum (ERC-20)', minDeposit: '10 SAND' },
    { symbol: 'AXS', name: 'Axie Infinity', network: 'Ethereum (ERC-20)', minDeposit: '1 AXS' },
    { symbol: 'FLOW', name: 'Flow', network: 'Flow', minDeposit: '1 FLOW' },
    { symbol: 'ENJ', name: 'Enjin', network: 'Ethereum (ERC-20)', minDeposit: '10 ENJ' },
    { symbol: 'BAT', name: 'Basic Attention Token', network: 'Ethereum (ERC-20)', minDeposit: '50 BAT' },
    { symbol: 'ZEC', name: 'Zcash', network: 'Zcash', minDeposit: '0.05 ZEC' },
    { symbol: 'DASH', name: 'Dash', network: 'Dash', minDeposit: '0.1 DASH' },
    { symbol: 'NEO', name: 'Neo', network: 'Neo', minDeposit: '1 NEO' },
    { symbol: 'IOTA', name: 'IOTA', network: 'IOTA', minDeposit: '10 MIOTA' },
    { symbol: 'WAVES', name: 'Waves', network: 'Waves', minDeposit: '5 WAVES' },
    { symbol: 'ONT', name: 'Ontology', network: 'Ontology', minDeposit: '10 ONT' },
    { symbol: 'QTUM', name: 'Qtum', network: 'Qtum', minDeposit: '1 QTUM' },
    { symbol: 'ZIL', name: 'Zilliqa', network: 'Zilliqa', minDeposit: '100 ZIL' },
    { symbol: 'SC', name: 'Siacoin', network: 'Siacoin', minDeposit: '500 SC' },
    { symbol: 'ZRX', name: '0x', network: 'Ethereum (ERC-20)', minDeposit: '10 ZRX' },
    { symbol: 'LRC', name: 'Loopring', network: 'Ethereum (ERC-20)', minDeposit: '10 LRC' },
    { symbol: 'YFI', name: 'yearn.finance', network: 'Ethereum (ERC-20)', minDeposit: '0.001 YFI' },
    { symbol: 'CRV', name: 'Curve DAO', network: 'Ethereum (ERC-20)', minDeposit: '5 CRV' },
    { symbol: 'BAL', name: 'Balancer', network: 'Ethereum (ERC-20)', minDeposit: '1 BAL' },
    { symbol: '1INCH', name: '1inch', network: 'Ethereum (ERC-20)', minDeposit: '10 1INCH' },
    { symbol: 'CAKE', name: 'PancakeSwap', network: 'BSC (BEP-20)', minDeposit: '5 CAKE' },
    { symbol: 'GRT', name: 'The Graph', network: 'Ethereum (ERC-20)', minDeposit: '50 GRT' },
    { symbol: 'AR', name: 'Arweave', network: 'Arweave', minDeposit: '0.5 AR' },
    { symbol: 'CVX', name: 'Convex Finance', network: 'Ethereum (ERC-20)', minDeposit: '1 CVX' },
    { symbol: 'FTM', name: 'Fantom', network: 'Fantom', minDeposit: '10 FTM' },
    { symbol: 'ONE', name: 'Harmony', network: 'Harmony', minDeposit: '100 ONE' },
    { symbol: 'EGLD', name: 'MultiversX', network: 'MultiversX', minDeposit: '0.5 EGLD' },
    { symbol: 'CELO', name: 'Celo', network: 'Celo', minDeposit: '5 CELO' },
    { symbol: 'KSM', name: 'Kusama', network: 'Kusama', minDeposit: '0.1 KSM' },
    { symbol: 'BCH', name: 'Bitcoin Cash', network: 'Bitcoin Cash', minDeposit: '0.01 BCH' },
    { symbol: 'ETC', name: 'Ethereum Classic', network: 'Ethereum Classic', minDeposit: '0.5 ETC' },
  ];

  useEffect(() => {
    const t = localStorage.getItem('uzu-admin-token');
    const a = localStorage.getItem('uzu-admin-user');
    if (!t || !a) { router.push('/admin/login'); return; }
    let parsedAdmin: unknown;
    try {
      parsedAdmin = JSON.parse(a);
    } catch (error) {
      console.error('[Admin] Invalid stored admin profile:', error);
      localStorage.removeItem('uzu-admin-token');
      localStorage.removeItem('uzu-admin-user');
      router.push('/admin/login');
      return;
    }
    if (
      !parsedAdmin ||
      typeof parsedAdmin !== 'object' ||
      typeof (parsedAdmin as { fullName?: unknown }).fullName !== 'string' ||
      typeof (parsedAdmin as { role?: unknown }).role !== 'string'
    ) {
      console.error('[Admin] Stored admin profile is incomplete.');
      localStorage.removeItem('uzu-admin-token');
      localStorage.removeItem('uzu-admin-user');
      router.push('/admin/login');
      return;
    }
    setToken(t);
    setAdmin(parsedAdmin);
    fetchAllData(t);
    // Auto-refresh snapshot every 15s so new users appear instantly
    const interval = setInterval(() => {
      const storedToken = localStorage.getItem('uzu-admin-token');
      if (storedToken) fetchUsers(storedToken);
    }, 15000);
    return () => clearInterval(interval);
  }, [router]);

  const fetchAllData = async (t: string) => {
    // Keep existing data visible while fetching fresh snapshot (no wipe flash)
    const [snapshotLoaded] = await Promise.all([
      fetchUsers(t),
      fetchTransactions(t),
      fetchCryptoAddresses(t),
      fetchCryptoDeposits(t),
      fetchExchangeRates(),
    ]);
    return snapshotLoaded;
  };

  const fetchExchangeRates = async () => {
    try {
      const res = await fetch('/api/rates');
      if (!res.ok) throw new Error(`Could not load exchange rates (HTTP ${res.status}).`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error('The server returned an invalid exchange-rate list.');
      setExchangeRates(data);
      setExchangeRatesError('');
    } catch (err) {
      console.error('[Admin] fetchExchangeRates error:', err);
      setExchangeRatesError(err instanceof Error ? err.message : 'Could not load exchange rates.');
    }
  };

  const fetchUsers = async (t: string) => {
    const requestId = ++snapshotRequestId.current;
    setSnapshotLoading(true);
    setSnapshotError('');
    try {
      const res = await fetch('/api/admin/snapshot', { headers: { Authorization: `Bearer ${t}` } });
      if (res.status === 401 || res.status === 403) {
        logout();
        return false;
      }
      if (!res.ok) throw new Error(`Could not load account data (HTTP ${res.status}).`);
      const data = await res.json();
      const snapshot = data.snapshot;
      if (
        !Array.isArray(snapshot?.users) ||
        typeof snapshot.timestamp !== 'string' ||
        !snapshot.stats ||
        !Number.isFinite(snapshot.stats.totalUsers) ||
        !Number.isFinite(snapshot.stats.pendingTransactions) ||
        !Number.isFinite(snapshot.stats.settledTransactions)
      ) {
        throw new Error('The server returned an invalid account snapshot.');
      }
      if (requestId === snapshotRequestId.current) {
        setUsers(snapshot.users);
        setSnapshotStats(snapshot.stats);
        setSnapshotTime(snapshot.timestamp);
        setSnapshotError('');
      }
      return requestId === snapshotRequestId.current;
    } catch (err) {
      console.error('[Admin] fetchUsers error:', err);
      if (requestId === snapshotRequestId.current) {
        setSnapshotError('Account snapshot could not be refreshed. Previously loaded data is still shown.');
      }
      return false;
    } finally {
      if (requestId === snapshotRequestId.current) {
        setSnapshotLoading(false);
        setLoading(false);
      }
    }
  };

  const fetchTransactions = async (t: string) => {
    try {
      const res = await fetch('/api/admin/transactions', { headers: { Authorization: `Bearer ${t}` } });
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok) throw new Error(`Could not load transactions (HTTP ${res.status}).`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error('The server returned an invalid transaction list.');
      setTransactions(data);
      setDataError('');
    } catch (err) {
      console.error('[Admin] fetchTransactions error:', err);
      setDataError('Transaction data could not be refreshed. Your current session is still active; try again shortly.');
    }
  };

  const fetchCryptoAddresses = async (t: string) => {
    try {
      const res = await fetch('/api/admin/crypto', { headers: { Authorization: `Bearer ${t}` } });
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok) throw new Error(`Could not load crypto configuration (HTTP ${res.status}).`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error('The server returned an invalid crypto address list.');
      setCryptoAddresses(data);
      setDataError('');
    } catch (err) {
      console.error('[Admin] fetchCryptoAddresses error:', err);
      setDataError('Crypto configuration could not be refreshed. Your current session is still active; try again shortly.');
    }
  };

  const fetchCryptoDeposits = async (t: string) => {
    try {
      const res = await fetch('/api/admin/crypto/deposits', { headers: { Authorization: `Bearer ${t}` } });
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok) throw new Error(`Could not load crypto deposit requests (HTTP ${res.status}).`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error('The server returned an invalid crypto deposit list.');
      setCryptoDeposits(data);
      setDataError('');
    } catch (err) {
      console.error('[Admin] fetchCryptoDeposits error:', err);
      setDataError('Crypto deposit requests could not be refreshed. Your current session is still active; try again shortly.');
    }
  };

  const handleSnapshotRefresh = async () => {
    if (!token) return;
    setOperationError('');
    setOperationSuccess('');
    setSnapshotLoading(true);
    setSnapshotError('');
    try {
      const res = await fetch('/api/admin/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok || !data.snapshot) throw new Error(data.error || `Could not refresh data (HTTP ${res.status}).`);
      setSnapshotTime(data.snapshot.timestamp);
      if (!await fetchAllData(token)) {
        throw new Error('Account snapshot could not be refreshed. Previously loaded data is still shown.');
      }
      setOperationSuccess('Admin data refreshed.');
    } catch (err) {
      console.error('[Admin] snapshot refresh error:', err);
      const message = err instanceof Error ? err.message : 'Could not refresh admin data.';
      setSnapshotError(message);
      setOperationError(message);
    } finally {
      setSnapshotLoading(false);
    }
  };

  const handleTransaction = async () => {
    if (!token || !txForm.userId || !txForm.amount) return;
    setTxLoading(true);
    setTxSuccess('');
    setOperationError('');
    setOperationSuccess('');
    try {
      const res = await fetch('/api/admin/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...txForm, amount: parseFloat(txForm.amount), accountType: txForm.accountType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Transaction failed');
      setTxSuccess(`Internal ledger ${txForm.type === 'credit' ? 'credit' : 'debit'} recorded for ${selectedUser?.fullName}. This does not move funds through a bank or payment network.`);
      setTxForm({ ...txForm, amount: '', description: '' });
      // Inline snapshot data from mutation response — updates admin panel in milliseconds
      if (data.snapshot?.timestamp) setSnapshotTime(data.snapshot.timestamp);
      await Promise.all([fetchUsers(token), fetchTransactions(token)]);
    } catch (err) {
      console.error('[Admin] ledger adjustment error:', err);
      setOperationError(err instanceof Error ? err.message : 'Could not record the ledger adjustment.');
    } finally {
      setTxLoading(false);
    }
  };

  const handleStatusChange = async (transactionId: string, newStatus: string, failureReason?: string) => {
    if (!token) return;
    setStatusLoading(transactionId);
    setOperationError('');
    try {
      const res = await fetch('/api/admin/transactions/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ transactionId, status: newStatus, failureReason }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok) throw new Error(data.error || `Could not update transaction (HTTP ${res.status}).`);
      await fetchAllData(token);
      setOperationSuccess(newStatus === 'REJECTED'
        ? 'Wire request rejected. No funds were moved.'
        : 'Transaction status updated. This is an internal record, not confirmation of external settlement.');
    } catch (err) {
      console.error('[Admin] transaction status error:', err);
      setOperationError(err instanceof Error ? err.message : 'Could not update transaction status.');
    } finally { setStatusLoading(null); }
  };

  const handleAccountToggle = async (accountId: string, isActive: boolean) => {
    if (!token) return;
    setAccountLoading(accountId);
    setOperationError('');
    try {
      const res = await fetch('/api/admin/accounts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ accountId, isActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok) throw new Error(data.error || `Could not update account (HTTP ${res.status}).`);
      await fetchAllData(token);
      setOperationSuccess('Account status updated.');
    } catch (err) {
      console.error('[Admin] account status error:', err);
      setOperationError(err instanceof Error ? err.message : 'Could not update account status.');
    } finally { setAccountLoading(null); }
  };

  const handlePauseTransfer = async (userId: string, transferPaused: boolean) => {
    if (!token) return;
    setStatusLoading(`pause-${userId}`);
    setOperationError('');
    try {
      const res = await fetch('/api/admin/users/pause-transfer', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId, transferPaused }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok) throw new Error(data.error || `Could not update transfer controls (HTTP ${res.status}).`);
      await fetchAllData(token);
      setOperationSuccess(transferPaused ? 'Transfers resumed.' : 'Transfers paused.');
    } catch (err) {
      console.error('[Admin] transfer control error:', err);
      setOperationError(err instanceof Error ? err.message : 'Could not update transfer controls.');
    } finally { setStatusLoading(null); }
  };

  const handleDeleteUser = async (userId: string, fullName: string) => {
    if (!token) return;
    if (!confirm(`⚠️ Permanently delete user "${fullName}"?\n\nThis will remove ALL their accounts, transactions, and data. They can re-register.`)) return;
    setStatusLoading(`delete-${userId}`);
    setOperationError('');
    try {
      const res = await fetch('/api/admin/users/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Delete failed');
      }
      await fetchAllData(token);
      setOperationSuccess(`User ${fullName} deleted.`);
    } catch (err) {
      console.error('[Admin] user deletion error:', err);
      setOperationError(err instanceof Error ? err.message : 'Could not delete user.');
    } finally { setStatusLoading(null); }
  };

  const handleCryptoSave = async () => {
    if (!token || !cryptoForm.symbol || !cryptoForm.name || !cryptoForm.network || !cryptoForm.address) return;
    setCryptoLoading(true);
    setCryptoSuccess('');
    setOperationError('');
    try {
      const res = await fetch('/api/admin/crypto', {
        method: editingCrypto ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(editingCrypto ? { id: editingCrypto, ...cryptoForm } : cryptoForm),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok) throw new Error(data.error || `Could not save crypto configuration (HTTP ${res.status}).`);
      setCryptoSuccess(editingCrypto ? 'Crypto address updated!' : 'Crypto address added!');
      setCryptoForm({ symbol: '', name: '', network: '', address: '', minDeposit: '' });
      setEditingCrypto(null);
      await fetchCryptoAddresses(token);
      setOperationSuccess(editingCrypto ? 'Crypto address updated.' : 'Crypto address added.');
    } catch (err) {
      console.error('[Admin] crypto configuration error:', err);
      setOperationError(err instanceof Error ? err.message : 'Could not save crypto configuration.');
    }
    finally { setCryptoLoading(false); }
  };

  const handleCryptoEdit = (addr: any) => {
    setCryptoForm({ symbol: addr.symbol, name: addr.name, network: addr.network, address: addr.address, minDeposit: addr.minDeposit || '' });
    setEditingCrypto(addr.id);
  };

  const handleCryptoDelete = async (id: string) => {
    if (!token) return;
    setCryptoLoading(true);
    setOperationError('');
    try {
      const res = await fetch('/api/admin/crypto', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id, isActive: false }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        logout();
        return;
      }
      if (!res.ok) throw new Error(data.error || `Could not deactivate crypto address (HTTP ${res.status}).`);
      await fetchCryptoAddresses(token);
      setOperationSuccess('Crypto address deactivated.');
    } catch (err) {
      console.error('[Admin] crypto address deactivation error:', err);
      setOperationError(err instanceof Error ? err.message : 'Could not deactivate crypto address.');
    }
    finally { setCryptoLoading(false); }
  };

  const logout = () => {
    localStorage.removeItem('uzu-admin-token');
    localStorage.removeItem('uzu-admin-user');
    router.push('/admin/login');
  };

  const filteredUsers = users.filter(u =>
    u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredTransactions = transactions.filter(tx =>
    tx.id.toLowerCase().includes(txSearch.toLowerCase()) ||
    tx.destinationBankSwift.toLowerCase().includes(txSearch.toLowerCase()) ||
    tx.destinationBankName.toLowerCase().includes(txSearch.toLowerCase()) ||
    tx.beneficiaryName.toLowerCase().includes(txSearch.toLowerCase()) ||
    tx.initiatedBy?.fullName?.toLowerCase().includes(txSearch.toLowerCase())
  );

  const totalAccounts = users.reduce((sum, user) => sum + user.accounts.length, 0);
  const totalUsers = snapshotStats?.totalUsers ?? users.length;
  const pendingTx = snapshotStats?.pendingTransactions
    ?? transactions.filter(t => ['INITIATED', 'HASHED', 'MULTISIG_PENDING', 'PENDING_REVIEW'].includes(t.status)).length;
  const settledTx = snapshotStats?.settledTransactions
    ?? transactions.filter(t => t.status === 'SETTLED').length;

  const getStatusColor = (status: string) => {
    const map: Record<string, string> = {
      PENDING_REVIEW: 'bg-amber-500/10 text-amber-400',
      INITIATED: 'bg-blue-500/10 text-blue-400',
      HASHED: 'bg-purple-500/10 text-purple-400',
      MULTISIG_PENDING: 'bg-amber-500/10 text-amber-400',
      CLEARED: 'bg-cyan-500/10 text-cyan-400',
      SETTLED: 'bg-emerald-500/10 text-emerald-400',
      FAILED: 'bg-red-500/10 text-red-400',
      REJECTED: 'bg-red-500/10 text-red-400',
      REVERSED: 'bg-orange-500/10 text-orange-400',
    };
    return map[status] || 'bg-slate-500/10 text-slate-400';
  };

  if (loading) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-50 bg-slate-800/90 backdrop-blur-xl border-b border-slate-700">
        <div className="flex items-center justify-between px-6 h-16">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-yellow-500 flex items-center justify-center">
              <Shield size={18} className="text-slate-900" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">Admin Panel</h1>
              <p className="text-[10px] text-slate-400">{admin?.fullName} • {admin?.role}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`hidden sm:inline text-[10px] ${
                snapshotError ? 'text-amber-300' : snapshotLoading ? 'text-blue-300' : snapshotTime ? 'text-emerald-300' : 'text-slate-400'
              }`}
              title={snapshotError || (snapshotTime ? `Last verified ${new Date(snapshotTime).toLocaleString()}` : 'No verified snapshot yet')}
              aria-live="polite"
            >
              {snapshotError ? 'Snapshot delayed' : snapshotLoading ? 'Refreshing snapshot…' : snapshotTime ? `Snapshot ${new Date(snapshotTime).toLocaleTimeString()}` : 'Snapshot unavailable'}
            </span>
            <button type="button" onClick={() => { if (token) fetchAllData(token); }} className="p-2 rounded-lg bg-slate-700 text-slate-400 hover:text-white transition-colors" aria-label="Refresh admin data">
              <RefreshCw size={16} />
            </button>
            <button type="button" onClick={logout} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 text-red-400 text-xs font-medium hover:bg-red-500/20 transition-colors">
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>
      </header>

      <div className="p-6 space-y-6">
        {dataError && (
          <div role="alert" className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            <AlertTriangle size={18} className="shrink-0" />
            <span>{dataError}</span>
          </div>
        )}
        {operationError && (
          <div role="alert" className="flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            <AlertTriangle size={18} className="shrink-0" />
            <span>{operationError}</span>
          </div>
        )}
        {operationSuccess && (
          <div role="status" className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            <Check size={18} className="shrink-0" />
            <span>{operationSuccess}</span>
          </div>
        )}
        {/* Stats — from DB snapshot */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400"><Users size={20} /></div>
              <div><p className="text-xs text-slate-400">Total Users</p><p className="text-xl font-bold text-white">{totalUsers}</p></div>
            </div>
          </div>
          <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-400"><Wallet size={20} /></div>
              <div>
                <p className="text-xs text-slate-400">Accounts</p>
                <p className="text-xl font-bold text-white">{totalAccounts}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[9px] text-slate-400">Balances are grouped by currency below</span>
                </div>
              </div>
            </div>
          </div>
          <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400"><Clock size={20} /></div>
              <div>
                <p className="text-xs text-slate-400">Pending</p>
                <p className="text-xl font-bold text-white">{pendingTx}</p>
                {cryptoDeposits.filter(d => d.status === 'PENDING').length > 0 && (
                  <span className="text-[9px] text-amber-400 mt-0.5">+{cryptoDeposits.filter(d => d.status === 'PENDING').length} unverified crypto claims</span>
                )}
              </div>
            </div>
          </div>
          <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400"><Check size={20} /></div>
              <div><p className="text-xs text-slate-400">Marked settled internally</p><p className="text-xl font-bold text-white">{settledTx}</p></div>
            </div>
          </div>
        </div>

        {/* Data status */}
        <div className="flex items-center justify-between bg-slate-800/60 rounded-xl border border-slate-700/50 p-3">
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <div className={`w-2 h-2 rounded-full ${
              snapshotError ? 'bg-amber-400' : snapshotLoading ? 'bg-blue-400 animate-pulse' : snapshotTime ? 'bg-emerald-400' : 'bg-slate-500'
            }`} />
            <span>
              {snapshotError ? snapshotError : snapshotLoading ? 'Refreshing admin snapshot…' : `Verified snapshot — ${totalUsers} users`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleSnapshotRefresh}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold text-xs hover:brightness-110 transition-all">
              <RefreshCw size={14} /> Refresh data
            </button>
          </div>
          {snapshotTime && <span className="text-slate-400 text-[10px] ml-2 font-mono">Last verified: {new Date(snapshotTime).toLocaleTimeString()}</span>}
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-700 pb-3 overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview', icon: BarChart3 },
            { id: 'users', label: 'Users', icon: Users },
            { id: 'funds', label: 'Fund Control', icon: DollarSign },
            { id: 'transactions', label: 'Transactions', icon: Clock },
            { id: 'accounts', label: 'Accounts', icon: Building2 },
            { id: 'rates', label: 'Exchange Rates', icon: Globe },
            { id: 'deposits', label: 'Crypto Claims', icon: Bitcoin },
            { id: 'crypto', label: 'Crypto Control', icon: ExternalLink },
          ].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === tab.id ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' : 'text-slate-400 hover:text-white'}`}>
              <tab.icon size={16} /> {tab.label}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-5">
              <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2"><Activity size={16} className="text-amber-400" /> Recent Users</h3>
              <div className="space-y-2">
                {users.slice(0, 5).map(u => (
                  <div key={u.id} className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-slate-700/50 transition-colors">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-white">{u.fullName.charAt(0)}</div>
                      <div><p className="text-sm text-white">{u.fullName}</p><p className="text-[10px] text-slate-500">{u.email}</p></div>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${u.kycStatus === 'VERIFIED' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}>Stored: {u.kycStatus}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-5">
              <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2"><Clock size={16} className="text-amber-400" /> Recent Transactions</h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {transactions.slice(0, 8).map(tx => (
                  <div key={tx.id} className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-slate-700/50 transition-colors">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-slate-700 flex items-center justify-center text-xs font-bold text-white">
                        {tx.sourceCurrency === tx.destinationCurrency ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                      </div>
                      <div>
                        <p className="text-xs text-white font-medium">{getAdminTransactionDestination(tx)}</p>
                        <p className="text-[9px] text-slate-500">{tx.initiatedBy?.fullName || 'Unknown'}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-white">{formatCurrencyAmount(tx.sourceAmount, tx.sourceCurrency)}</p>
                      <span className={`text-[8px] px-1.5 py-0.5 rounded ${getStatusColor(tx.status)}`}>{tx.status.replace('_', ' ')}</span>
                    </div>
                  </div>
                ))}
                {transactions.length === 0 && <p className="text-sm text-slate-500 text-center py-4">No transactions yet</p>}
              </div>
            </div>
            <div className="lg:col-span-2 bg-slate-800/80 rounded-xl border border-slate-700 p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Wallet size={16} className="text-amber-400" /> Snapshot balances by currency
                </h3>
                {snapshotTime && <span className="text-[10px] text-slate-500">Verified {new Date(snapshotTime).toLocaleTimeString()}</span>}
              </div>
              {Object.entries(snapshotStats?.balancesByCurrency ?? {}).length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {Object.entries(snapshotStats?.balancesByCurrency ?? {})
                    .sort(([currencyA], [currencyB]) => currencyA.localeCompare(currencyB))
                    .map(([currency, balance]) => (
                      <div key={currency} className="rounded-xl border border-slate-700 bg-slate-900/60 px-3 py-3">
                        <p className="text-[10px] uppercase tracking-wide text-slate-500">{currency}</p>
                        <p className="mt-1 text-sm font-semibold text-white">{formatCurrencyAmount(balance, currency)}</p>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No account balances in the current snapshot.</p>
              )}
            </div>
          </div>
        )}

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input type="text" placeholder="Search users..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-800 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none" />
            </div>
            <div className="bg-slate-800/80 rounded-xl border border-slate-700 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-slate-700 text-slate-400 text-[10px] uppercase tracking-wider">
                    <th className="text-left p-3">User</th><th className="text-left p-3">Email</th><th className="text-left p-3">Accounts</th><th className="text-right p-3">Balances by Currency</th><th className="text-center p-3">Stored KYC Status</th><th className="text-center p-3">Actions</th>
                  </tr></thead>
                  <tbody>
                    {filteredUsers.map(u => (
                      <tr key={u.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                        <td className="p-3"><div className="flex items-center gap-2"><div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-white">{u.fullName.charAt(0)}</div><span className="text-white font-medium">{u.fullName}</span></div></td>
                        <td className="p-3 text-slate-400 text-xs">{u.email}</td>
                        <td className="p-3"><span className="text-xs text-slate-400">{u.accounts.length} accounts</span></td>
                        <td className="p-3 text-right text-white font-semibold">{formatAccountBalances(u.accounts)}</td>
                        <td className="p-3 text-center">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${u.kycStatus === 'VERIFIED' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}>Stored: {u.kycStatus}</span>
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button onClick={() => { setSelectedUser(u); setTxForm({ ...txForm, userId: u.id }); setActiveTab('funds'); }}
                              className="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-400 text-[9px] font-medium hover:bg-amber-500/20 transition-colors">
                              Funds
                            </button>
                            <button onClick={() => handlePauseTransfer(u.id, !(u as any).transferPaused)} disabled={statusLoading === `pause-${u.id}`}
                              className={`px-2 py-1 rounded-lg text-[9px] font-medium transition-colors disabled:opacity-50 ${(u as any).transferPaused ? 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20' : 'bg-orange-500/10 text-orange-400 hover:bg-orange-500/20'}`}>
                              {(u as any).transferPaused ? 'Resume' : 'Pause'}
                            </button>
                            <button onClick={() => handleDeleteUser(u.id, u.fullName)} disabled={statusLoading === `delete-${u.id}`}
                              className="px-2 py-1 rounded-lg bg-red-500/10 text-red-400 text-[9px] font-medium hover:bg-red-500/20 transition-colors disabled:opacity-50 flex items-center gap-1">
                              {statusLoading === `delete-${u.id}` ? <Loader2 size={10} className="animate-spin" /> : <Trash2 size={10} />}
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Fund Control Tab */}
        {activeTab === 'funds' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-5">
              <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2"><DollarSign size={16} className="text-amber-400" /> Push Transaction</h3>
              
              {txSuccess && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm mb-4">
                  <Check size={16} /> {txSuccess}
                </div>
              )}

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Select User</label>
                  <select value={txForm.userId} onChange={e => { const u = users.find(u => u.id === e.target.value); setSelectedUser(u || null); setTxForm({ ...txForm, userId: e.target.value, currency: u ? getCurrencyByCountryCode(u.countryCode) : 'USD' }); }}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none">
                    <option value="">Select a user...</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>)}
                  </select>
                </div>

                {selectedUser && (
                  <div className="p-3 rounded-xl bg-slate-900/50 border border-slate-700">
                    <p className="text-xs text-slate-400">Selected: <span className="text-white font-semibold">{selectedUser.fullName}</span></p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {selectedUser.accounts.map(a => (
                        <span key={a.id} className={`text-[10px] px-2 py-0.5 rounded-full ${a.isActive === false ? 'bg-red-900/30 text-red-400 line-through' : 'bg-slate-700 text-slate-300'}`}>
                          {formatCurrencyAmount(a.balance, a.currency)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400">Type</label>
                    <select value={txForm.type} onChange={e => setTxForm({ ...txForm, type: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none">
                      <option value="credit">Credit (Income)</option>
                      <option value="debit">Debit (Withdraw)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400">Account</label>
                    <select value={txForm.accountType} onChange={e => setTxForm({ ...txForm, accountType: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none">
                      <option value="CHECKING">Checking</option>
                      <option value="SAVINGS">Savings</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400">Currency</label>
                    <select value={txForm.currency} onChange={e => setTxForm({ ...txForm, currency: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none">
                      <option value="USD">🇺🇸 $ USD</option><option value="EUR">🇪🇺 € EUR</option><option value="GBP">🇬🇧 £ GBP</option>
                      <option value="JPY">🇯🇵 ¥ JPY</option><option value="CHF">🇨🇭 Fr CHF</option><option value="SGD">🇸🇬 S$ SGD</option>
                      <option value="AED">🇦🇪 د.إ AED</option><option value="NGN">🇳🇬 ₦ NGN</option><option value="ZAR">🇿🇦 R ZAR</option>
                      <option value="CAD">🇨🇦 C$ CAD</option><option value="AUD">🇦🇺 A$ AUD</option><option value="BRL">🇧🇷 R$ BRL</option>
                      <option value="INR">🇮🇳 ₹ INR</option><option value="CNY">🇨🇳 ¥ CNY</option><option value="KRW">🇰🇷 ₩ KRW</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Amount</label>
                  <input type="number" value={txForm.amount} onChange={e => setTxForm({ ...txForm, amount: e.target.value })} placeholder="0.00"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none" />
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Description</label>
                  <input type="text" value={txForm.description} onChange={e => setTxForm({ ...txForm, description: e.target.value })} placeholder="e.g. Salary Deposit, Bonus Payment"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none" />
                </div>

                <button onClick={handleTransaction} disabled={txLoading || !txForm.userId || !txForm.amount}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-900 font-bold text-sm hover:brightness-110 transition-all disabled:opacity-50">
                  {txLoading ? <><div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" /> Processing…</>
                    : <><Send size={16} /> {txForm.type === 'credit' ? 'Credit Funds' : 'Debit Funds'}</>}
                </button>
              </div>
            </div>

            <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-5">
              <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2"><Bell size={16} className="text-amber-400" /> User Notifications</h3>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {users.slice(0, 10).map(u => u.notifications?.slice(0, 3).map((n: any) => (
                  <div key={n.id} className="p-3 rounded-xl bg-slate-900/50 border border-slate-700">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-white">{n.title}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${n.type === 'CREDIT' ? 'bg-emerald-500/10 text-emerald-400' : n.type === 'DEBIT' ? 'bg-red-500/10 text-red-400' : 'bg-blue-500/10 text-blue-400'}`}>{n.type}</span>
                    </div>
                    <p className="text-[10px] text-slate-400">{n.message}</p>
                    <p className="text-[8px] text-slate-600 mt-1">{new Date(n.createdAt).toLocaleString()}</p>
                  </div>
                )))}
                {users.every(u => !u.notifications?.length) && <p className="text-sm text-slate-500 text-center py-8">No notifications yet. Push a transaction to create one.</p>}
              </div>
            </div>
          </div>
        )}

        {/* Transactions Tab */}
        {activeTab === 'transactions' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[10px] text-amber-300">
              Status actions only update internal records. They do not change account balances or confirm settlement by a bank or payment network. Posted ledger entries are locked; use a separate audited correction.
            </div>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input type="text" placeholder="Search by ID, bank, SWIFT, or user..." value={txSearch} onChange={e => setTxSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-800 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none" />
            </div>
            <div className="bg-slate-800/80 rounded-xl border border-slate-700 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-slate-700 text-slate-400 text-[10px] uppercase tracking-wider">
                    <th className="text-left p-3">ID</th>
                    <th className="text-left p-3">User</th>
                    <th className="text-left p-3">Destination</th>
                    <th className="text-right p-3">Amount</th>
                    <th className="text-right p-3">Fee</th>
                    <th className="text-center p-3">Stored Status</th>
                    <th className="text-center p-3">Actions</th>
                  </tr></thead>
                  <tbody>
                    {filteredTransactions.map(tx => (
                      <tr key={tx.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                        <td className="p-3"><span className="text-[10px] font-mono text-slate-400">{tx.id.slice(0, 8)}...</span></td>
                        <td className="p-3"><span className="text-xs text-white">{tx.initiatedBy?.fullName || 'Unknown'}</span></td>
                        <td className="p-3">
                          <div>
                            <p className="text-xs text-white">{getAdminTransactionDestination(tx)}</p>
                            <p className="text-[9px] text-slate-500 font-mono">{tx.destinationIban.slice(0, 12)}...</p>
                            {tx.status === 'PENDING_REVIEW' && <p className="mt-1 text-[9px] text-amber-400">Wire request — review only</p>}
                            {tx.beneficiaryName && (
                              <details className="mt-1 text-[9px] text-slate-400">
                                <summary className="cursor-pointer text-cyan-300">Full wire details</summary>
                                <div className="mt-2 space-y-1 break-words">
                                  <p>Beneficiary: {tx.beneficiaryName} · {tx.beneficiaryAddress} · {tx.beneficiaryCountry}</p>
                                  <p>Bank: {tx.destinationBankName} · {tx.destinationBankAddress} · {tx.destinationBankCountry}</p>
                                  <p>SWIFT/BIC: {tx.destinationBankSwift}</p>
                                  <p>IBAN/account: {tx.destinationIban}</p>
                                  {tx.paymentPurpose && <p>Purpose: {tx.paymentPurpose}</p>}
                                </div>
                              </details>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          <p className="text-xs font-semibold text-white">{formatCurrencyAmount(tx.sourceAmount, tx.sourceCurrency)}</p>
                          <p className="text-[9px] text-slate-500">{tx.sourceCurrency} → {tx.destinationCurrency}</p>
                        </td>
                        <td className="p-3 text-right">
                          <p className="text-xs text-slate-400">{formatCurrencyAmount(tx.fee, tx.sourceCurrency)}</p>
                        </td>
                        <td className="p-3 text-center">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${getStatusColor(tx.status)}`}>
                            {tx.status.replace('_', ' ')}
                          </span>
                          {tx.failureReason && <p className="text-[8px] text-red-400 mt-0.5">{tx.failureReason}</p>}
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {!isInternalLedgerTransaction(tx) && tx.status === 'PENDING_REVIEW' && (
                              <button onClick={() => {
                                const reason = prompt('Reason for rejecting this request:');
                                if (reason !== null) handleStatusChange(tx.id, 'REJECTED', reason);
                              }} disabled={statusLoading === tx.id}
                                className="px-2 py-1 rounded bg-red-500/10 text-red-400 text-[9px] hover:bg-red-500/20 transition-colors disabled:opacity-50">
                                Reject request
                              </button>
                            )}
                            {!isInternalLedgerTransaction(tx) && ['INITIATED', 'HASHED', 'MULTISIG_PENDING'].includes(tx.status) && (
                              <>
                                <button onClick={() => handleStatusChange(tx.id, 'CLEARED')} disabled={statusLoading === tx.id}
                                  className="px-2 py-1 rounded bg-cyan-500/10 text-cyan-400 text-[9px] hover:bg-cyan-500/20 transition-colors disabled:opacity-50">
                                  Clear
                                </button>
                                <button onClick={() => handleStatusChange(tx.id, 'SETTLED')} disabled={statusLoading === tx.id}
                                  className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 text-[9px] hover:bg-emerald-500/20 transition-colors disabled:opacity-50">
                                  Mark settled
                                </button>
                                <button onClick={() => {
                                  const reason = prompt('Failure reason:');
                                  if (reason) handleStatusChange(tx.id, 'FAILED', reason);
                                }} disabled={statusLoading === tx.id}
                                  className="px-2 py-1 rounded bg-red-500/10 text-red-400 text-[9px] hover:bg-red-500/20 transition-colors disabled:opacity-50">
                                  Mark failed
                                </button>
                              </>
                            )}
                            {!isInternalLedgerTransaction(tx) && tx.status === 'CLEARED' && (
                              <>
                                <button onClick={() => handleStatusChange(tx.id, 'SETTLED')} disabled={statusLoading === tx.id}
                                  className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 text-[9px] hover:bg-emerald-500/20 transition-colors disabled:opacity-50">
                                  Mark settled
                                </button>
                                <button onClick={() => {
                                  const reason = prompt('Failure reason:');
                                  if (reason) handleStatusChange(tx.id, 'FAILED', reason);
                                }} disabled={statusLoading === tx.id}
                                  className="px-2 py-1 rounded bg-red-500/10 text-red-400 text-[9px] hover:bg-red-500/20 transition-colors disabled:opacity-50">
                                  Mark failed
                                </button>
                              </>
                            )}
                            {!isInternalLedgerTransaction(tx) && ['INITIATED', 'HASHED', 'MULTISIG_PENDING', 'CLEARED', 'SETTLED'].includes(tx.status) && (
                              <button onClick={() => {
                                const reason = prompt('Reversal reason:');
                                if (reason) handleStatusChange(tx.id, 'REVERSED', reason);
                              }} disabled={statusLoading === tx.id}
                                title="Mark reversed in internal records"
                                aria-label="Mark reversed in internal records"
                                className="px-2 py-1 rounded bg-orange-500/10 text-orange-400 text-[9px] hover:bg-orange-500/20 transition-colors disabled:opacity-50">
                                <RotateCcw size={10} />
                              </button>
                            )}
                            {statusLoading === tx.id && <div className="w-3 h-3 border border-amber-500 border-t-transparent rounded-full animate-spin" />}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredTransactions.length === 0 && (
                      <tr><td colSpan={7} className="p-8 text-center text-sm text-slate-500">No transactions found</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Accounts Tab */}
        {activeTab === 'accounts' && (
          <div className="space-y-4">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input type="text" placeholder="Search users..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-800 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none" />
            </div>
            <div className="bg-slate-800/80 rounded-xl border border-slate-700 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-slate-700 text-slate-400 text-[10px] uppercase tracking-wider">
                    <th className="text-left p-3">User</th>
                    <th className="text-left p-3">Account</th>
                    <th className="text-left p-3">Type</th>
                    <th className="text-right p-3">Balance</th>
                    <th className="text-center p-3">Status</th>
                    <th className="text-center p-3">Toggle</th>
                  </tr></thead>
                  <tbody>
                    {filteredUsers.map(u => u.accounts.map(a => (
                      <tr key={a.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                        <td className="p-3"><span className="text-xs text-white">{u.fullName}</span></td>
                        <td className="p-3"><span className="text-[10px] font-mono text-slate-400">{a.accountNumber}</span></td>
                        <td className="p-3">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${a.accountType === 'CHECKING' ? 'bg-blue-500/10 text-blue-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                            {a.accountType}
                          </span>
                        </td>
                        <td className="p-3 text-right"><span className="text-xs font-semibold text-white">{formatCurrencyAmount(a.balance, a.currency)}</span></td>
                        <td className="p-3 text-center">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${a.isActive !== false ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                            {a.isActive !== false ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <button onClick={() => handleAccountToggle(a.id, a.isActive === false ? true : false)} disabled={accountLoading === a.id}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-medium transition-all ${
                              a.isActive !== false 
                                ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20' 
                                : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                            } disabled:opacity-50`}>
                            {accountLoading === a.id ? (
                              <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
                            ) : a.isActive !== false ? (
                              <><Ban size={10} /> Deactivate</>
                            ) : (
                              <><Check size={10} /> Activate</>
                            )}
                          </button>
                        </td>
                      </tr>
                    )))}
                    {filteredUsers.length === 0 && (
                      <tr><td colSpan={6} className="p-8 text-center text-sm text-slate-500">No users found</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Exchange Rates Tab */}
        {activeTab === 'rates' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
              <div>
                <h3 className="text-sm font-bold text-white">Exchange-rate quotes</h3>
                <p className="mt-1 text-[10px] text-slate-400">Read-only view. User-side conversions are estimates and do not move funds.</p>
              </div>
              <button onClick={() => void fetchExchangeRates()} className="rounded-lg border border-slate-600 px-3 py-2 text-xs text-slate-300 hover:border-amber-500/40">
                Refresh
              </button>
            </div>
            {exchangeRatesError && <p role="alert" className="text-xs text-red-300">{exchangeRatesError}</p>}
            <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-800/80">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-700 text-[10px] uppercase tracking-wider text-slate-400">
                      <th className="p-3 text-left">Pair</th>
                      <th className="p-3 text-right">Mid</th>
                      <th className="p-3 text-right">Bid</th>
                      <th className="p-3 text-right">Ask</th>
                      <th className="p-3 text-right">Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exchangeRates.slice().sort((a, b) => `${a.base}/${a.quote}`.localeCompare(`${b.base}/${b.quote}`)).map(rate => (
                      <tr key={`${rate.base}/${rate.quote}`} className="border-b border-slate-700/50">
                        <td className="p-3 font-medium text-white">{rate.base}/{rate.quote}</td>
                        <td className="p-3 text-right text-slate-200">{Number(rate.rate).toFixed(6)}</td>
                        <td className="p-3 text-right text-slate-400">{Number(rate.bid).toFixed(6)}</td>
                        <td className="p-3 text-right text-slate-400">{Number(rate.ask).toFixed(6)}</td>
                        <td className="p-3 text-right text-[10px] text-slate-500">{new Date(rate.updatedAt).toLocaleString()}</td>
                      </tr>
                    ))}
                    {exchangeRates.length === 0 && (
                      <tr><td colSpan={5} className="p-8 text-center text-sm text-slate-500">{exchangeRatesError ? 'Rates could not be loaded.' : 'No exchange rates are configured.'}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Crypto Deposits Tab */}
        {activeTab === 'deposits' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Bitcoin size={16} className="text-amber-400" />
                Unverified Crypto Claims
              </h3>
              <span className="text-xs text-slate-400">{cryptoDeposits.filter(d => d.status === 'PENDING').length} unverified claims</span>
            </div>
            <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[10px] text-amber-300">
              Claims are user-reported and remain pending. Independently verify the transaction on the correct blockchain before any separate account action; this board does not verify or credit deposits.
            </p>
            <div className="bg-slate-800/80 rounded-xl border border-slate-700 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-slate-700 text-slate-400 text-[10px] uppercase tracking-wider">
                    <th className="text-left p-3">User</th>
                    <th className="text-left p-3">Asset</th>
                    <th className="text-right p-3">Amount</th>
                    <th className="text-left p-3">TX Hash</th>
                    <th className="text-center p-3">Status</th>
                    <th className="text-center p-3">Date</th>
                    <th className="text-center p-3">Actions</th>
                  </tr></thead>
                  <tbody>
                    {cryptoDeposits.length === 0 ? (
                      <tr><td colSpan={7} className="p-8 text-center text-sm text-slate-500">No crypto deposit requests yet</td></tr>
                    ) : cryptoDeposits.map(d => (
                      <tr key={d.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-white">{d.user?.fullName?.charAt(0) || '?'}</div>
                            <div>
                              <p className="text-xs text-white font-medium">{d.user?.fullName || 'Unknown'}</p>
                              <p className="text-[9px] text-slate-500">{d.user?.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className="text-xs font-bold text-amber-400">{d.symbol}</span>
                        </td>
                        <td className="p-3 text-right">
                          <span className="text-xs font-semibold text-white">{d.amount} {d.symbol}</span>
                        </td>
                        <td className="p-3">
                          <code className="text-[9px] font-mono text-slate-400">{d.blockchainTxHash?.slice(0, 20)}...</code>
                        </td>
                        <td className="p-3 text-center">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${
                            d.status === 'PENDING' ? 'bg-amber-500/10 text-amber-400' :
                            d.status === 'APPROVED' ? 'bg-emerald-500/10 text-emerald-400' :
                            'bg-red-500/10 text-red-400'
                          }`}>{d.status}</span>
                        </td>
                        <td className="p-3 text-center text-[10px] text-slate-400">
                          {new Date(d.createdAt).toLocaleDateString()}
                        </td>
                        <td className="p-3 text-center">
                          {d.status === 'PENDING' ? (
                            <div className="flex items-center justify-center gap-1">
                              <span className="text-[9px] text-amber-400">Pending manual review — unverified, no automatic credit</span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Crypto Control Tab */}
        {activeTab === 'crypto' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Add/Edit Crypto Address */}
            <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-5">
              <p className="mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[10px] text-amber-300">
                Active addresses are visible to customers. Configure only addresses controlled by the platform and confirm the network. User claims remain pending; no blockchain monitoring or automatic account credit is enabled.
              </p>
              <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                <Bitcoin size={16} className="text-amber-400" />
                {editingCrypto ? 'Edit Crypto Address' : 'Add Crypto Address'}
              </h3>

              {cryptoSuccess && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm mb-4">
                  <Check size={16} /> {cryptoSuccess}
                </div>
              )}

              {/* Quick Preset Buttons */}
              <div className="mb-4">
                <label className="text-xs text-slate-400 mb-2 block">Quick Select Asset</label>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {CRYPTO_PRESETS.map(p => (
                    <button key={p.symbol} type="button" onClick={() => {
                      setCryptoForm({ symbol: p.symbol, name: p.name, network: p.network, address: cryptoForm.address, minDeposit: p.minDeposit });
                    }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-medium transition-all ${cryptoForm.symbol === p.symbol ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-slate-700 text-slate-400 border border-slate-600 hover:border-amber-500/30'}`}>
                      {p.symbol}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400">Symbol</label>
                    <input type="text" value={cryptoForm.symbol} onChange={e => setCryptoForm({ ...cryptoForm, symbol: e.target.value.toUpperCase() })}
                      placeholder="BTC" disabled={!!editingCrypto}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none disabled:opacity-50" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400">Name</label>
                    <input type="text" value={cryptoForm.name} onChange={e => setCryptoForm({ ...cryptoForm, name: e.target.value })}
                      placeholder="Bitcoin"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Network</label>
                  <input type="text" value={cryptoForm.network} onChange={e => setCryptoForm({ ...cryptoForm, network: e.target.value })}
                    placeholder="Bitcoin"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Deposit Address</label>
                  <textarea value={cryptoForm.address} onChange={e => setCryptoForm({ ...cryptoForm, address: e.target.value })}
                    placeholder="bc1q..."
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm font-mono focus:border-amber-500 outline-none resize-none" rows={2} />
                </div>
                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Min Deposit (optional)</label>
                  <input type="text" value={cryptoForm.minDeposit} onChange={e => setCryptoForm({ ...cryptoForm, minDeposit: e.target.value })}
                    placeholder="e.g. 0.001 BTC"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-600 text-white text-sm focus:border-amber-500 outline-none" />
                </div>

                <div className="flex gap-2">
                  {editingCrypto && (
                    <button onClick={() => { setEditingCrypto(null); setCryptoForm({ symbol: '', name: '', network: '', address: '', minDeposit: '' }); }}
                      className="px-4 py-2.5 rounded-xl bg-slate-700 text-slate-300 text-sm font-medium hover:bg-slate-600 transition-all">
                      Cancel
                    </button>
                  )}
                  <button onClick={handleCryptoSave} disabled={cryptoLoading || !cryptoForm.symbol || !cryptoForm.name || !cryptoForm.network || !cryptoForm.address}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-900 font-bold text-sm hover:brightness-110 transition-all disabled:opacity-50">
                    {cryptoLoading ? <><div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" /> Saving…</>
                      : <><Plus size={16} /> {editingCrypto ? 'Update Address' : 'Add Address'}</>}
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Crypto Addresses List */}
            <div className="bg-slate-800/80 rounded-xl border border-slate-700 p-5">
              <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
                <ExternalLink size={16} className="text-amber-400" />
                Crypto Deposit Addresses
              </h3>
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {cryptoAddresses.length === 0 ? (
                  <div className="text-center py-8">
                    <Bitcoin size={32} className="text-slate-600 mx-auto mb-2" />
                    <p className="text-sm text-slate-500">No crypto addresses configured yet.</p>
                    <p className="text-[10px] text-slate-600">Add addresses above — users will see them in their Crypto Wallet.</p>
                  </div>
                ) : cryptoAddresses.map(addr => (
                  <div key={addr.id} className={`p-4 rounded-xl border transition-all ${addr.isActive ? 'bg-slate-900/50 border-slate-600' : 'bg-slate-900/30 border-slate-700/50 opacity-60'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-400 text-xs font-bold">{addr.symbol}</div>
                        <div>
                          <p className="text-sm font-semibold text-white">{addr.name}</p>
                          <p className="text-[10px] text-slate-500">{addr.network} • {addr.isActive ? 'Active' : 'Inactive'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={() => handleCryptoEdit(addr)} className="p-1.5 rounded-lg bg-slate-700 text-slate-400 hover:text-amber-400 transition-all">
                          <Edit3 size={12} />
                        </button>
                        {addr.isActive && (
                          <button onClick={() => handleCryptoDelete(addr.id)} className="p-1.5 rounded-lg bg-slate-700 text-slate-400 hover:text-red-400 transition-all">
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-800 border border-slate-700">
                      <code className="flex-1 text-[10px] font-mono text-slate-300 break-all">{addr.address}</code>
                      <button onClick={() => { navigator.clipboard.writeText(addr.address); setCopiedCrypto(addr.id); setTimeout(() => setCopiedCrypto(null), 2000); }}
                        className="p-1 rounded text-slate-500 hover:text-amber-400 shrink-0">
                        {copiedCrypto === addr.id ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                      </button>
                    </div>
                    {addr.minDeposit && <p className="text-[9px] text-slate-500 mt-1">Min deposit: {addr.minDeposit}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}