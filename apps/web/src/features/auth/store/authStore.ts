import { create } from 'zustand';
import type { AuthSessionResponse, UserProfile } from '@codecrush/shared';

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

/**
 * In-memory only authentication store.
 * Access tokens and user credentials are NEVER written to localStorage or persisted storage.
 */
interface AuthStoreState {
  user: UserProfile | null;
  accessToken: string | null;
  status: AuthStatus;
  isLoggingOut: boolean;
  setLoading: () => void;
  startLogout: () => void;
  finishLogout: () => void;
  setSession: (session: AuthSessionResponse) => void;
  setUser: (user: UserProfile) => void;
  clearSession: (keepLoggingOut?: boolean) => void;
}

export const useAuthStore = create<AuthStoreState>()((set) => ({
  user: null,
  accessToken: null,
  status: 'idle',
  isLoggingOut: false,

  setLoading: () =>
    set((state) => ({
      ...state,
      status: state.status === 'authenticated' ? 'authenticated' : 'loading',
    })),

  startLogout: () => set({ isLoggingOut: true }),

  finishLogout: () => set({ isLoggingOut: false }),

  setSession: (session) =>
    set({
      user: session.user,
      accessToken: session.accessToken,
      status: 'authenticated',
      isLoggingOut: false,
    }),

  setUser: (user) =>
    set((state) => ({
      ...state,
      user,
    })),

  clearSession: (keepLoggingOut = false) =>
    set({
      user: null,
      accessToken: null,
      status: 'unauthenticated',
      isLoggingOut: keepLoggingOut,
    }),
}));
