'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiRequest } from '@/lib/api-client';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  mobile?: string | null;
  userType: 'CUSTOMER' | 'ADMIN';
  adminId?: string;
  role?: string;
  roleSlug?: string;
  permissions?: string[];
  mobileVerifiedAt?: string | null;
}

interface AuthState {
  user: AuthUser | null;
  isHydrated: boolean;
  setUser: (user: AuthUser | null) => void;
  setHydrated: (val: boolean) => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isHydrated: false,
      setUser: (user) => set({ user }),
      setHydrated: (val) => set({ isHydrated: val }),
      logout: async () => {
        try {
          await apiRequest('/auth/logout', { method: 'POST' });
        } catch {
          // Clear client session even if token already expired
        }
        set({ user: null });
      },
    }),
    {
      name: 'qsh-auth-user',
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    },
  ),
);
