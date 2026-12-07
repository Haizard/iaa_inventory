import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartLine {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  price: number;
  currency: string;
  imageUrl: string | null;
  /** What the catalogue said was available when the line was added. */
  maxQuantity: number;
  quantity: number;
}

interface CartState {
  lines: CartLine[];
  open: boolean;
  setOpen: (open: boolean) => void;
  add: (line: Omit<CartLine, 'quantity'>, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      open: false,
      setOpen: (open) => set({ open }),
      add: (line, quantity = 1) =>
        set((state) => {
          const existing = state.lines.find((item) => item.productId === line.productId);
          if (existing) {
            const next = Math.min(existing.quantity + quantity, Math.max(line.maxQuantity, 1));
            return {
              open: true,
              lines: state.lines.map((item) =>
                item.productId === line.productId ? { ...item, quantity: next, maxQuantity: line.maxQuantity } : item
              ),
            };
          }
          return {
            open: true,
            lines: [...state.lines, { ...line, quantity: Math.max(1, quantity) }],
          };
        }),
      setQuantity: (productId, quantity) =>
        set((state) => ({
          lines: state.lines
            .map((item) =>
              item.productId === productId
                ? {
                    ...item,
                    quantity: Math.max(0, Math.min(quantity, Math.max(item.maxQuantity, 1))),
                  }
                : item
            )
            .filter((item) => item.quantity > 0),
        })),
      remove: (productId) =>
        set((state) => ({ lines: state.lines.filter((item) => item.productId !== productId) })),
      clear: () => set({ lines: [], open: false }),
    }),
    {
      name: 'midrock-cart',
      // Only the lines are worth keeping between visits.
      partialize: (state) => ({ lines: state.lines }) as unknown as CartState,
    }
  )
);

export const cartCount = (lines: CartLine[]): number =>
  lines.reduce((total, line) => total + line.quantity, 0);

export const cartTotal = (lines: CartLine[]): number =>
  lines.reduce((total, line) => total + line.price * line.quantity, 0);
