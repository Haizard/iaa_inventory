import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CUSTOMER_TOKEN_KEY } from '@/lib/customer-api';

export interface CustomerAccount {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  isApproved: boolean;
}

interface CustomerAuthState {
  customer: CustomerAccount | null;
  token: string | null;
  setAuth: (customer: CustomerAccount, token: string) => void;
  logout: () => void;
}

export const useCustomerAuthStore = create<CustomerAuthState>()(
  persist(
    (set) => ({
      customer: null,
      token: null,
      setAuth: (customer, token) => {
        localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
        set({ customer, token });
      },
      logout: () => {
        localStorage.removeItem(CUSTOMER_TOKEN_KEY);
        set({ customer: null, token: null });
      },
    }),
    { name: 'customer-auth-storage' }
  )
);
