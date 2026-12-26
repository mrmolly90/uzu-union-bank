'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { UserProfile, AuthTokens } from '@/types';
import { useSnapshotStore } from './snapshot';

interface AuthState {
  user: UserProfile | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  hydrated: boolean;
  setAuth: (user: UserProfile, tokens: AuthTokens) => void;
  clearAuth: () => void;
  updateUser: (user: UserProfile) => void;
  setHydrated: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      tokens: null,
      isAuthenticated: false,
      hydrated: false,

      setAuth: (user, tokens) => {
        if (get().user?.id !== user.id) {
          useSnapshotStore.getState().clearSnapshot();
        }
        set({ user, tokens, isAuthenticated: true });
      },

      clearAuth: () => {
        // Also clear the snapshot store so stale data doesn't persist across logins
        useSnapshotStore.getState().clearSnapshot();
        set({ user: null, tokens: null, isAuthenticated: false });
      },

      updateUser: (user) =>
        set({ user }),

      setHydrated: () =>
        set({ hydrated: true }),
    }),
    {
      name: 'uzu-auth',
      partialize: (state) => ({
        user: state.user,
        tokens: state.tokens,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) state.setHydrated();
      },
    }
  )
);