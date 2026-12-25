import { ArrowLeftRight, Clock, LayoutDashboard, Shield } from 'lucide-react';

const features = [
  {
    icon: LayoutDashboard,
    title: 'Account overview',
    description: 'Review account balances and account types in the responsive web dashboard.',
  },
  {
    icon: ArrowLeftRight,
    title: 'Supported transfers',
    description: 'Use available transfer workflows when your account and server configuration allow them.',
  },
  {
    icon: Clock,
    title: 'Transaction history',
    description: 'Review recorded transactions and their current status.',
  },
  {
    icon: Shield,
    title: 'Account access',
    description: 'Sign in with your email, password, and bank PIN.',
  },
];

export function MobileBanking() {
  return (
    <section className="relative z-10 py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto" aria-label="Responsive account dashboard">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
        <div className="relative flex justify-center">
          <div className="relative w-[280px] sm:w-[320px]">
            <div className="relative bg-bybit-surface rounded-[2.5rem] border-4 border-bybit-border p-3 shadow-2xl">
              <div className="flex items-center justify-between px-2 pb-2 text-[10px] text-gray-400">
                <span className="font-semibold">Preview</span>
                <span>Responsive web dashboard</span>
              </div>
              <div className="bg-bybit-bg rounded-[2rem] overflow-hidden">
                <div className="bg-bybit-surface px-4 pt-6 pb-3 flex items-center justify-between text-[10px] text-gray-400">
                  <span className="font-semibold">UZU UNION</span>
                  <span className="px-2 py-1 rounded-full bg-bybit-yellow/10 text-bybit-yellow">Illustration</span>
                </div>
                <div className="px-4 py-5 space-y-4">
                  <div>
                    <p className="text-[10px] text-gray-500">Account balance</p>
                    <p className="text-2xl font-bold text-white">—</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {['Checking', 'Savings'].map(account => (
                      <div key={account} className="bg-bybit-surface rounded-xl p-3">
                        <p className="text-[9px] text-gray-500">{account}</p>
                        <p className="text-sm font-bold text-white">—</p>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {['Accounts', 'Activity', 'Transfer', 'Profile'].map(action => (
                      <div key={action} className="flex flex-col items-center gap-1">
                        <div className="w-10 h-10 rounded-full bg-bybit-surface border border-bybit-border flex items-center justify-center">
                          <div className="w-4 h-4 rounded-full bg-bybit-yellow/20" />
                        </div>
                        <span className="text-[9px] text-gray-400">{action}</span>
                      </div>
                    ))}
                  </div>
                  <div className="p-3 rounded-xl bg-bybit-surface border border-bybit-border text-center">
                    <p className="text-xs text-gray-400">Example interface only</p>
                    <p className="text-[10px] text-gray-500 mt-1">No customer data or transactions are shown.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-8">
          <div className="space-y-4">
            <span className="text-xs font-mono text-bybit-yellow tracking-widest uppercase font-semibold">Responsive web dashboard</span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white">
              Your account tools, <span className="text-bybit-yellow">wherever you sign in</span>
            </h2>
            <p className="text-slate-400 text-sm sm:text-base max-w-lg">
              This application provides a responsive web dashboard. The illustration is not a mobile banking app and contains no real account information.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {features.map(({ icon: Icon, title, description }) => (
              <article key={title} className="p-5 space-y-3 rounded-2xl bg-bybit-surface border border-bybit-border hover:border-bybit-yellow/30 transition-all">
                <div className="w-10 h-10 rounded-xl bg-bybit-yellow/10 border border-bybit-yellow/30 flex items-center justify-center text-bybit-yellow">
                  <Icon size={20} />
                </div>
                <h3 className="text-sm font-bold text-white">{title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
