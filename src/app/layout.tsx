import type { Metadata } from 'next';
import Script from 'next/script';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ToastContainer } from '@/components/ui/Toast';
import { AuthSnapshotProvider } from '@/components/layout/AuthSnapshotProvider';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'UZU UNION — Account Management',
  description:
    'Account management with email, password, and bank-PIN sign-in.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const smartSuppKey = process.env.NEXT_PUBLIC_SMARTSUPP_KEY?.trim();
  const hasValidSmartSuppKey = Boolean(smartSuppKey && /^[A-Za-z0-9_-]+$/.test(smartSuppKey));

  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-bybit-bg text-gray-100 antialiased min-h-screen relative">
        <AuthSnapshotProvider>
          <div className="relative z-10">
            {children}
          </div>
        </AuthSnapshotProvider>
        <ToastContainer />
        {hasValidSmartSuppKey && (
          <Script id="smartsupp-loader" strategy="lazyOnload">
            {`(function(d) {
              var w = window;
              w._smartsupp = w._smartsupp || {};
              w._smartsupp.key = ${JSON.stringify(smartSuppKey)};
              w.smartsupp = w.smartsupp || function() { (w.smartsupp._ = w.smartsupp._ || []).push(arguments); };
              w.smartsupp._ = w.smartsupp._ || [];
              var s = d.createElement('script');
              s.async = true;
              s.src = 'https://www.smartsuppchat.com/loader.js?';
              d.head.appendChild(s);
            })(document);`}
          </Script>
        )}
      </body>
    </html>
  );
}