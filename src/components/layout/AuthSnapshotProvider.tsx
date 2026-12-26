'use client';

import { useEffect } from 'react';
import { useAuthStore } from '@/store/auth';
import { useSnapshotStore } from '@/store/snapshot';

/**
 * AuthSnapshotProvider — wraps the app and automatically fetches a verified
 * DB snapshot whenever the user's authentication state changes.
 * This ensures that user store info is always displayed from live DB data
 * whenever the user visits any page in the application.
 */
export function AuthSnapshotProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, hydrated } = useAuthStore();
  const fetchSnapshot = useSnapshotStore(s => s.fetchSnapshot);

  useEffect(() => {
    localStorage.removeItem('uzu-snapshot');
  }, []);

  useEffect(() => {
    if (!hydrated || !isAuthenticated) return;

    const { tokens } = useAuthStore.getState();
    if (!tokens?.accessToken) return;

    // Fetch a verified DB snapshot on every authenticated page visit
    // The dashboard uses this verified database state for account displays.
    fetchSnapshot(tokens.accessToken).catch(() => {
      console.warn('[AuthSnapshotProvider] Snapshot refresh failed; the dashboard will show stale status.');
    });
  }, [hydrated, isAuthenticated, fetchSnapshot]);

  return <>{children}</>;
}