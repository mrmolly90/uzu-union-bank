'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { useAuthStore } from '@/store/auth';
import { COUNTRIES } from '@/lib/countries';
import { ArrowLeft, User, Shield, Mail, Phone, Calendar, MapPin, Briefcase, Lock, Globe, Copy, Check, IdCard } from 'lucide-react';

export default function ProfilePage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const copyEmail = async () => {
    if (!user?.email) return;
    try {
      await navigator.clipboard.writeText(user.email);
      setCopied(true);
      setCopyError('');
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('[Profile] Could not copy email:', error);
      setCopyError('Could not copy the email address. Check your browser permissions.');
    }
  };

  const country = COUNTRIES.find(c => c.code === user?.countryCode);
  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : 'Not available';
  const kycStatus = user?.kycStatus || 'PENDING';
  const kycLabel = kycStatus === 'VERIFIED'
    ? 'Stored: Verified'
    : kycStatus === 'REJECTED'
      ? 'Stored: Rejected'
      : 'Stored: Pending';
  const kycVariant = kycStatus === 'VERIFIED'
    ? 'confirmed'
    : kycStatus === 'REJECTED'
      ? 'error'
      : 'pending';

  return (
    <div className="min-h-screen bg-bybit-bg">
      <div className="max-w-3xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => router.push('/dashboard')} className="p-2 rounded-xl text-gray-400 hover:text-bybit-yellow hover:bg-bybit-elevated transition-all" aria-label="Back to dashboard">
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-xl font-bold text-white">My Profile</h1>
            <p className="text-xs text-gray-500">Personal information and account details</p>
          </div>
        </div>

        <Card className="p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-bybit-yellow to-amber-500 flex items-center justify-center text-bybit-bg text-2xl font-bold shrink-0" aria-hidden="true">
              {user?.fullName?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U'}
            </div>
            <div className="flex-1 text-center sm:text-left">
              <div className="flex flex-col sm:flex-row items-center sm:justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-white">{user?.fullName || 'User'}</h2>
                  <p className="text-sm text-gray-400">{user?.email || 'Email unavailable'}</p>
                </div>
                <Badge variant="default">Account profile</Badge>
              </div>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 mt-3">
                <div className="flex items-center gap-1 text-xs text-gray-500">
                  <MapPin size={12} /> {country?.flag} {country?.name || 'Country not available'}
                </div>
                <div className="flex items-center gap-1 text-xs text-gray-500">
                  <Calendar size={12} /> Member since {memberSince}
                </div>
                <div className="flex items-center gap-1 text-xs text-gray-500">
                  <Shield size={12} /> {kycLabel}
                </div>
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
            <User size={18} className="text-bybit-yellow" /> Personal Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <p className="text-[10px] text-gray-500 uppercase tracking-wider flex items-center gap-1"><User size={12} /> Full Name</p>
              <p className="text-sm font-semibold text-white mt-1">{user?.fullName || 'Not provided'}</p>
            </div>
            <div className="p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <p className="text-[10px] text-gray-500 uppercase tracking-wider flex items-center gap-1"><Mail size={12} /> Email Address</p>
              <div className="flex items-center gap-1 mt-1">
                <p className="text-sm font-semibold text-white">{user?.email || 'Not provided'}</p>
                <button type="button" onClick={copyEmail} disabled={!user?.email} className="p-1 rounded text-gray-500 hover:text-bybit-yellow disabled:opacity-50" aria-label="Copy email address">
                  {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                </button>
              </div>
              {copyError && <p className="text-xs text-red-400 mt-1" role="alert">{copyError}</p>}
            </div>
            <div className="p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <p className="text-[10px] text-gray-500 uppercase tracking-wider flex items-center gap-1"><Globe size={12} /> Country</p>
              <p className="text-sm font-semibold text-white mt-1">{country?.flag} {country?.name || 'Not provided'}</p>
            </div>
            <div className="p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <p className="text-[10px] text-gray-500 uppercase tracking-wider flex items-center gap-1"><Phone size={12} /> Phone</p>
              <p className="text-sm font-semibold text-white mt-1">{user?.phone || 'Not provided'}</p>
            </div>
            <div className="p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <p className="text-[10px] text-gray-500 uppercase tracking-wider flex items-center gap-1"><Calendar size={12} /> Date of Birth</p>
              <p className="text-sm font-semibold text-white mt-1">{user?.dob || 'Not provided'}</p>
            </div>
            <div className="p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <p className="text-[10px] text-gray-500 uppercase tracking-wider flex items-center gap-1"><Briefcase size={12} /> Occupation</p>
              <p className="text-sm font-semibold text-white mt-1">{user?.occupation || 'Not provided'}</p>
            </div>
            <div className="p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border sm:col-span-2">
              <p className="text-[10px] text-gray-500 uppercase tracking-wider flex items-center gap-1"><MapPin size={12} /> Address</p>
              <p className="text-sm font-semibold text-white mt-1">{user?.address || 'Not provided'}</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
            <Shield size={18} className="text-bybit-yellow" /> Security &amp; Account Status
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-center justify-between p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <div className="flex items-center gap-3"><Lock size={18} className="text-bybit-yellow" /><div><p className="text-sm text-white font-medium">Password</p><p className="text-[10px] text-gray-500">Stored as a one-way hash</p></div></div>
              <Badge variant="confirmed">Protected</Badge>
            </div>
            <div className="flex items-center justify-between p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
            <div className="flex items-center gap-3"><IdCard size={18} className="text-bybit-yellow" /><div><p className="text-sm text-white font-medium">Stored KYC Status</p><p className="text-[10px] text-gray-500">No identity review workflow is available</p></div></div>
              <Badge variant={kycVariant}>{kycLabel}</Badge>
            </div>
            <div className="flex items-center justify-between p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <div className="flex items-center gap-3"><Lock size={18} className="text-bybit-yellow" /><div><p className="text-sm text-white font-medium">Bank PIN</p><p className="text-[10px] text-gray-500">Required during sign-in</p></div></div>
              <Badge variant="confirmed">Required</Badge>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-bold text-white mb-6">Account Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <p className="text-[10px] text-gray-500 uppercase">Member Since</p>
              <p className="text-sm font-semibold text-white mt-1">{memberSince}</p>
            </div>
            <div className="p-4 rounded-xl bg-bybit-elevated/50 border border-bybit-border">
              <p className="text-[10px] text-gray-500 uppercase">Stored KYC Status</p>
              <p className="text-sm font-semibold text-white mt-1">{kycLabel}</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
