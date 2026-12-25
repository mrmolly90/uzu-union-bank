'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { useAuthStore } from '@/store/auth';
import { AlertCircle } from 'lucide-react';

export default function TransferPage() {
  const router = useRouter();
  const { isAuthenticated, hydrated } = useAuthStore();

  useEffect(() => {
    if (hydrated && !isAuthenticated) router.replace('/login');
  }, [hydrated, isAuthenticated, router]);

  if (!hydrated || !isAuthenticated) return null;

  return (
    <div className="min-h-screen bg-bybit-bg flex items-center justify-center p-4">
      <Card className="max-w-lg w-full p-8 text-center">
        <div className="w-14 h-14 rounded-full bg-amber-500/10 flex items-center justify-center mx-auto mb-4">
          <AlertCircle size={28} className="text-amber-400" />
        </div>
        <h1 className="text-xl font-bold text-white mb-2">Wire transfers are unavailable</h1>
        <p className="text-sm text-gray-400">
          External payment processing is not configured for this application. No funds will be moved or debited.
        </p>
        <button
          type="button"
          onClick={() => router.push('/dashboard')}
          className="mt-6 w-full px-4 py-3 rounded-xl bg-bybit-yellow text-bybit-bg font-bold text-sm hover:brightness-110 transition-all"
        >
          Return to dashboard
        </button>
      </Card>
    </div>
  );
}
