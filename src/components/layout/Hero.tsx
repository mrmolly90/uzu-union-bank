'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { ArrowUpRight, Lock, Shield } from 'lucide-react';

export function Hero() {
  const router = useRouter();

  return (
    <section className="relative z-10 pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center min-h-[90vh]" aria-label="Introduction">
      <div className="lg:col-span-7 space-y-8">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-bybit-surface border border-bybit-border text-bybit-yellow text-xs font-semibold tracking-wide uppercase">
          <span className="w-2 h-2 rounded-full bg-bybit-yellow" />
          Email, password and bank PIN sign-in
        </div>

        <h1 className="text-5xl lg:text-7xl font-extrabold tracking-tight text-white leading-none">
          DIGITAL BANKING.
          <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-bybit-yellow via-yellow-200 to-amber-500">
            CLEAR CONTROLS.
          </span>
          <br />
          BUILT AROUND YOU.
        </h1>

        <p className="text-slate-400 text-lg max-w-xl leading-relaxed">
          Review account balances and activity, and manage supported transfers from one dashboard.
        </p>

        <div className="flex flex-wrap items-center gap-4">
          <Button variant="primary" size="lg" onClick={() => router.push('/register')}>
            Create an Account <ArrowUpRight size={18} />
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => document.getElementById('security')?.scrollIntoView({ behavior: 'smooth' })}
          >
            Explore Security
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-6 border-t border-bybit-border">
          <div>
            <p className="text-xs text-slate-400">Password storage</p>
            <p className="text-lg font-bold text-white">One-way hash</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Sign-in</p>
            <p className="text-lg font-bold text-white">Password + PIN</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Account access</p>
            <p className="text-lg font-bold text-white">User controls</p>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5">
        <div className="relative p-6 sm:p-8 rounded-3xl bg-bybit-surface/90 border border-bybit-border backdrop-blur-2xl shadow-card-hover space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-bybit-yellow/10 border border-bybit-yellow/30 flex items-center justify-center text-bybit-yellow">
              <Shield size={20} />
            </div>
            <div>
              <h2 className="text-white font-bold">Account security</h2>
              <p className="text-xs text-slate-400">Sign-in features available in this app</p>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-gradient-to-br from-bybit-elevated to-bybit-bg border border-bybit-border space-y-3">
            <p className="text-xs text-slate-400 uppercase tracking-wider">Sign-in method</p>
            <p className="text-2xl font-extrabold text-white">Password + bank PIN</p>
            <p className="text-sm text-slate-400">
              The app verifies your password and bank PIN during sign-in.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-bybit-bg border border-bybit-border/50">
              <Lock size={18} className="text-bybit-yellow shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">Password hashing</p>
                <p className="text-xs text-slate-400">Passwords are stored as one-way hashes.</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-bybit-bg border border-bybit-border/50">
              <Shield size={18} className="text-bybit-yellow shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">Transfer controls</p>
                <p className="text-xs text-slate-400">Transfers can be paused on an account.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
