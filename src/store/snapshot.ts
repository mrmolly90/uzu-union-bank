/* ==========================================================================
   UZU UNION BANK — DB Snapshot Store
   Maintains a verified point-in-time snapshot of user data from the DB.
   Refreshes on login, page visits, and after critical actions (transfers, funding).
   Displays user store info instantly from verified DB state.
   ========================================================================== */

import { create } from 'zustand';
import { DbSnapshotSchema, type DbSnapshot } from '@/types/snapshot';

let latestRequestId = 0;
const inFlightRequests = new Map<string, Promise<DbSnapshot>>();

interface SnapshotState {
  /** The current verified DB snapshot */
  snapshot: DbSnapshot | null;
  /** Whether a snapshot fetch is in progress */
  loading: boolean;
  /** Last error message */
  error: string | null;
  /** Timestamp of last successful fetch */
  lastFetched: string | null;

  /** Fetch a fresh snapshot from the DB API */
  fetchSnapshot: (accessToken: string) => Promise<DbSnapshot>;
  /** Clear the snapshot (e.g., on logout) */
  clearSnapshot: () => void;
  /** Set snapshot data directly (e.g., after a mutation we know the result) */
  setSnapshot: (snapshot: DbSnapshot) => void;
}

export const useSnapshotStore = create<SnapshotState>()(
  (set) => ({
    snapshot: null,
    loading: false,
    error: null,
    lastFetched: null,

    fetchSnapshot: async (accessToken: string) => {
      const existingRequest = inFlightRequests.get(accessToken);
      if (existingRequest) return existingRequest;

      const requestId = ++latestRequestId;
      set({ loading: true, error: null });
      const request = Promise.resolve().then(async () => {
        try {
          const res = await fetch('/api/snapshot', {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({ error: 'Failed to fetch snapshot' }));
            throw new Error(errData.error || 'Failed to fetch snapshot');
          }
          const data: unknown = await res.json();
          const snapshotData = data && typeof data === 'object' && 'snapshot' in data
            ? data.snapshot
            : undefined;
          const result = DbSnapshotSchema.safeParse(snapshotData);
          if (!result.success) {
            throw new Error('The server returned an invalid account snapshot.');
          }
          const snapshot = result.data;
          if (requestId === latestRequestId) {
            set({
              snapshot,
              loading: false,
              error: null,
              lastFetched: snapshot.timestamp,
            });
          }
          return snapshot;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to fetch snapshot';
          if (requestId === latestRequestId) set({ loading: false, error: msg });
          throw err;
        } finally {
          if (inFlightRequests.get(accessToken) === request) {
            inFlightRequests.delete(accessToken);
          }
        }
      });
      inFlightRequests.set(accessToken, request);
      return request;
    },

    clearSnapshot: () => {
      latestRequestId++;
      inFlightRequests.clear();
      set({ snapshot: null, loading: false, error: null, lastFetched: null });
    },

    setSnapshot: (snapshot: DbSnapshot) => {
      latestRequestId++;
      inFlightRequests.clear();
      set({ snapshot, loading: false, lastFetched: snapshot.timestamp, error: null });
    },
  })
);