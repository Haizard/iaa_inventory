import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface RoleInfo {
  id: string;
  name: string;
  description?: string | null;
  permissions: string[];
  isSystem: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: RoleInfo;
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  setAuth: (user: AuthUser, token: string) => void;
  setUser: (user: AuthUser) => void;
  logout: () => void;
  isAdmin: () => boolean;
  isManager: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      setAuth: (user, token) => {
        localStorage.setItem('token', token);
        set({ user, token });
      },
      setUser: (user) => set({ user }),
      logout: () => {
        localStorage.removeItem('token');
        set({ user: null, token: null });
      },
      isAdmin: () =>
        Boolean(
          get().user?.role?.permissions?.some((permission) =>
            ['roles.create', 'roles.edit', 'roles.delete'].includes(permission)
          )
        ),
      isManager: () =>
        Boolean(
          get().user?.role?.permissions?.some((permission) =>
            ['products.edit', 'users.edit', 'reports.view'].includes(permission)
          )
        ),
    }),
    { name: 'auth-storage' }
  )
);
