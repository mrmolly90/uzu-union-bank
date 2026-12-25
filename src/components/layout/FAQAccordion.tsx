'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

const faqs = [
  {
    q: 'How do I sign in?',
    a: 'Sign-in uses your email address and password, followed by your bank PIN.',
  },
  {
    q: 'What can I do from the dashboard?',
    a: 'The dashboard can show your recorded account balances and transactions. Some transfer workflows are available when the required account and server configuration are in place.',
  },
  {
    q: 'Can I get a payment card or download a statement?',
    a: 'Card issuance and statement downloads are not available in this application yet.',
  },
  {
    q: 'Are my deposits FDIC insured?',
    a: 'This site does not verify deposit-insurance coverage or identify an insured partner institution. Confirm the institution and its official disclosures before depositing funds.',
  },
  {
    q: 'Does this application support biometrics or two-factor authentication?',
    a: 'Biometric sign-in and authenticator-based two-factor authentication are not currently offered in the application.',
  },
  {
    q: 'Are displayed exchange rates guaranteed?',
    a: 'Exchange-rate data may be unavailable or change. Any displayed quote should be confirmed before relying on it for a transaction.',
  },
];

export function FAQAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section id="faq" className="relative z-10 py-24 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto scroll-mt-24" aria-label="Frequently asked questions">
      <div className="text-center space-y-4 mb-14">
        <span className="text-xs font-mono text-bybit-yellow tracking-widest uppercase font-semibold">FAQ</span>
        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white">
          Questions? We&apos;ve Got <span className="text-bybit-yellow">Answers</span>
        </h2>
      </div>

      <div className="space-y-3">
        {faqs.map((faq, i) => {
          const isOpen = openIndex === i;
          const answerId = `faq-answer-${i}`;
          return (
            <article key={faq.q} className="rounded-2xl bg-bybit-surface border border-bybit-border overflow-hidden transition-all duration-300">
              <button
                type="button"
                className="w-full flex items-center justify-between px-6 py-5 text-left text-white font-medium hover:bg-bybit-elevated transition-colors"
                onClick={() => setOpenIndex(isOpen ? null : i)}
                aria-expanded={isOpen}
                aria-controls={answerId}
              >
                <span className="text-sm sm:text-base pr-4">{faq.q}</span>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={`text-bybit-yellow shrink-0 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <div
                id={answerId}
                role="region"
                aria-hidden={!isOpen}
                className={`overflow-hidden transition-all duration-300 ${isOpen ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}
              >
                <div className="px-6 pb-5 text-sm text-slate-400 leading-relaxed">
                  {faq.a}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
