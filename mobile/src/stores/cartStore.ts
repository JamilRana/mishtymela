import { create } from "zustand";
import type { Product } from "@/types/models";

export interface CartItem {
  productId: string;
  name: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  stockQty: number;
}

interface CartState {
  items: CartItem[];
  boxes: Record<string, number>;
  discount: number;
  paid: number | null;
  accountId: string;
  customerName: string;
  contactId: string | null;
  addItem: (p: Product) => void;
  updateQty: (productId: string, qty: number) => void;
  removeItem: (productId: string) => void;
  setBoxQty: (productId: string, qty: number) => void;
  setDiscount: (discount: number) => void;
  setPaid: (paid: number | null) => void;
  setAccountId: (id: string) => void;
  setCustomerName: (name: string) => void;
  setContactId: (id: string | null) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>((set) => ({
  items: [],
  boxes: {},
  discount: 0,
  paid: null,
  accountId: "",
  customerName: "",
  contactId: null,

  addItem: (p) =>
    set((state) => {
      const existing = state.items.find((i) => i.productId === p.id);
      const step = p.unit === "kg" ? 0.5 : 1;
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.productId === p.id ? { ...i, quantity: Math.round((i.quantity + step) * 1000) / 1000 } : i
          ),
        };
      }
      return {
        items: [
          ...state.items,
          {
            productId: p.id,
            name: p.name,
            unit: p.unit,
            unitPrice: p.sellingPrice,
            quantity: step,
            stockQty: p.stockQty,
          },
        ],
      };
    }),

  updateQty: (productId, qty) =>
    set((state) => ({
      items:
        qty <= 0
          ? state.items.filter((i) => i.productId !== productId)
          : state.items.map((i) => (i.productId === productId ? { ...i, quantity: qty } : i)),
    })),

  removeItem: (productId) =>
    set((state) => ({
      items: state.items.filter((i) => i.productId !== productId),
    })),

  setBoxQty: (productId, qty) =>
    set((state) => ({
      boxes: { ...state.boxes, [productId]: Math.max(0, qty) },
    })),

  setDiscount: (discount) => set({ discount: Math.max(0, discount) }),
  setPaid: (paid) => set({ paid }),
  setAccountId: (accountId) => set({ accountId }),
  setCustomerName: (customerName) => set({ customerName }),
  setContactId: (contactId) => set({ contactId }),

  clear: () =>
    set((state) => ({
      items: [],
      boxes: {},
      discount: 0,
      paid: null,
      customerName: "",
      contactId: null,
      accountId: state.accountId,
    })),
}));
