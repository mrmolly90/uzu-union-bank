'use client';

import { useRouter } from 'next/navigation';
import { Wallet, PiggyBank, CheckCircle2 } from 'lucide-react';

const accounts = [
  {
    title: 'Checking',
    description: 'Review your checking balance and recent account activity from the dashboard.',
    icon: Wallet,
    features: ['View account balance', 'Review transaction history', 'Use supported account transfers'],
  },
  {
    title: 'Savings',
    description: 'Keep track of your savings balance and activity alongside your other accounts.',
    icon: PiggyBank,
    features: ['View account balance', 'Review transaction history', 'Transfer between eligible accounts'],
  },
];

export function AccountGrid() {
  const router = useRouter();

  return (
    <section id="accounts" className="relative z-10 py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto scroll-mt-24" aria-label="Account types">
      <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
        <h2 className="text-3xl lg:text-5xl font-extrabold text-white">
          Your accounts, <span className="text-bybit-yellow">in one place</span>
        </h2>
        <p className="text-slate-400">
          Sign in to view the accounts associated with your profile and their latest recorded activity.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {accounts.map(({ title, description, icon: Icon, features }) => (
          <article
            key={title}
            className="p-8 rounded-3xl bg-bybit-surface border border-bybit-border hover:border-bybit-yellow/50 transition-all duration-300 shadow-card-hover flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="w-14 h-14 rounded-2xl bg-bybit-yellow/10 border border-bybit-yellow/30 flex items-center justify-center text-bybit-yellow">
                <Icon className="w-7 h-7" />
              </div>
              <h3 className="text-2xl font-bold text-white">{title} Account</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{description}</p>
              <ul className="space-y-3 pt-4 border-t border-bybit-border">
                {features.map(feature => (
                  <li key={feature} className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-bybit-yellow shrink-0" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              onClick={() => router.push('/register')}
              className="mt-8 w-full py-3 rounded-xl bg-bybit-bg border border-bybit-border text-white font-semibold hover:bg-bybit-yellow hover:text-bybit-bg transition-all"
            >
              Create an Account
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
