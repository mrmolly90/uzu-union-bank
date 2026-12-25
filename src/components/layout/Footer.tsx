const footerLinks = [
  {
    title: 'Accounts',
    links: [
      { label: 'Checking', href: '#accounts' },
      { label: 'Savings', href: '#accounts' },
      { label: 'Card services', href: '#cards' },
    ],
  },
  {
    title: 'Information',
    links: [
      { label: 'Security features', href: '#security' },
      { label: 'Frequently asked questions', href: '#faq' },
      { label: 'About this application', href: '#about' },
    ],
  },
  {
    title: 'Account access',
    links: [
      { label: 'Log in', href: '/login' },
      { label: 'Create an account', href: '/register' },
    ],
  },
];

export function Footer() {
  return (
    <footer id="about" className="relative z-10 bg-bybit-surface/80 border-t border-bybit-border pt-16 pb-8 text-gray-400 text-sm scroll-mt-24" role="contentinfo">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 pb-12 border-b border-bybit-border">
          <div className="col-span-2 md:col-span-1 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-bybit-yellow flex items-center justify-center">
                <span className="text-bybit-bg font-extrabold text-sm">U</span>
              </div>
              <span className="text-base font-extrabold text-white">
                UZU <span className="text-bybit-yellow">UNION</span>
              </span>
            </div>
            <p className="text-xs leading-relaxed text-gray-500">
              Account access uses email, password, and a bank PIN. Review official product terms and disclosures before relying on any financial service.
            </p>
          </div>
          {footerLinks.map((column) => (
            <div key={column.title}>
              <h2 className="text-xs font-bold text-white uppercase tracking-wider mb-4">{column.title}</h2>
              <ul className="space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <a href={link.href} className="text-xs text-gray-500 hover:text-bybit-yellow transition-colors">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-8">
          <p className="text-xs text-gray-500">
            &copy; {new Date().getFullYear()} UZU UNION. This application does not verify deposit-insurance coverage or regulatory status.
          </p>
          <a href="#faq" className="text-xs text-gray-500 hover:text-bybit-yellow transition-colors">
            Review important information
          </a>
        </div>
      </div>
    </footer>
  );
}
