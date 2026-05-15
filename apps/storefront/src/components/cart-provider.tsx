'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { CartDto } from '@groceryos/types';
import { cartApi, getSessionKey } from '@/lib/cart-client';

interface CartContextValue {
  cart: CartDto | null;
  loading: boolean;
  sessionKey: string;
  refresh: () => Promise<void>;
  addItem: (variantId: string, quantity?: number) => Promise<void>;
  setQuantity: (variantId: string, quantity: number) => Promise<void>;
  removeItem: (variantId: string) => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [sessionKey, setSessionKey] = useState('');
  const [cart, setCart] = useState<CartDto | null>(null);
  const [loading, setLoading] = useState(true);

  // Mount: pick up (or create) the session key, then load the cart.
  useEffect(() => {
    const k = getSessionKey();
    setSessionKey(k);
    cartApi
      .get(k)
      .then((c) => setCart(c))
      .catch(() => setCart(null))
      .finally(() => setLoading(false));
  }, []);

  const refresh = useCallback(async () => {
    if (!sessionKey) return;
    const c = await cartApi.get(sessionKey);
    setCart(c);
  }, [sessionKey]);

  const addItem = useCallback(
    async (variantId: string, quantity = 1) => {
      if (!sessionKey) return;
      const c = await cartApi.add(sessionKey, variantId, quantity);
      setCart(c);
    },
    [sessionKey],
  );

  const setQuantity = useCallback(
    async (variantId: string, quantity: number) => {
      if (!sessionKey) return;
      const c = await cartApi.setQty(sessionKey, variantId, quantity);
      setCart(c);
    },
    [sessionKey],
  );

  const removeItem = useCallback(
    async (variantId: string) => {
      if (!sessionKey) return;
      const c = await cartApi.remove(sessionKey, variantId);
      setCart(c);
    },
    [sessionKey],
  );

  const value = useMemo<CartContextValue>(
    () => ({ cart, loading, sessionKey, refresh, addItem, setQuantity, removeItem }),
    [cart, loading, sessionKey, refresh, addItem, setQuantity, removeItem],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
