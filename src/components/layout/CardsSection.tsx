import { CreditCard } from 'lucide-react';

export function CardsSection() {
  return (
    <section id="cards" className="relative z-10 py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto scroll-mt-24" aria-label="Card services">
      <div className="rounded-3xl bg-bybit-surface border border-bybit-border p-8 sm:p-12 text-center">
        <div className="w-14 h-14 rounded-2xl bg-bybit-yellow/10 border border-bybit-yellow/30 flex items-center justify-center text-bybit-yellow mx-auto mb-6">
          <CreditCard size={28} />
        </div>
        <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
          Card services <span className="text-bybit-yellow">are not available yet</span>
        </h2>
        <p className="text-slate-400 max-w-2xl mx-auto mt-4 leading-relaxed">
          This application does not currently issue or manage payment cards. We will update this page if card services become available.
        </p>
      </div>
    </section>
  );
}
