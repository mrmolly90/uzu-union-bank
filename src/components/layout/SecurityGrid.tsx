import { Lock, KeyRound, PauseCircle, ReceiptText } from 'lucide-react';

const features = [
  {
    icon: Lock,
    title: 'Password hashing',
    description: 'Account passwords are stored as one-way hashes rather than readable passwords.',
  },
  {
    icon: KeyRound,
    title: 'Password and PIN sign-in',
    description: 'The sign-in flow verifies your email, password, and bank PIN.',
  },
  {
    icon: PauseCircle,
    title: 'Transfer controls',
    description: 'An account transfer pause can be applied through the administration tools.',
  },
  {
    icon: ReceiptText,
    title: 'Account activity',
    description: 'Review recorded account transactions and their current statuses in the dashboard.',
  },
];

export function SecurityGrid() {
  return (
    <section id="security" className="relative z-10 py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto scroll-mt-24" aria-label="Account security features">
      <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
        <h2 className="text-3xl lg:text-5xl font-extrabold text-white">
          Security features, <span className="text-bybit-yellow">clearly stated</span>
        </h2>
        <p className="text-slate-400">
          These are the sign-in and account controls currently implemented in this application. We do not claim unimplemented encryption, biometric, card, or deposit-insurance features.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
        {features.map(({ icon: Icon, title, description }) => (
          <article key={title} className="p-6 space-y-5 rounded-2xl bg-bybit-surface border border-bybit-border hover:border-bybit-yellow/50 transition-all duration-300 shadow-card-hover">
            <div className="w-12 h-12 rounded-xl bg-bybit-yellow/10 border border-bybit-yellow/30 flex items-center justify-center text-bybit-yellow">
              <Icon size={24} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white mb-2">{title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{description}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
