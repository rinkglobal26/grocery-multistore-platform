/**
 * Client-side cart helpers — runs in the browser.
 * The cart's "session key" is a UUID stored in localStorage; it identifies
 * the cart on the API. We never put real user data in here.
 */
import type {
  CartDto,
  OrderDto,
  OrderWithPaymentDto,
  PlacePickupOrderInput,
  DeliverySlotDto,
} from '@groceryos/types';

const SESSION_STORAGE_KEY = 'goss_cart_session';

export function getSessionKey(): string {
  if (typeof window === 'undefined') return '';
  let key = window.localStorage.getItem(SESSION_STORAGE_KEY);
  if (!key) {
    key = crypto.randomUUID();
    window.localStorage.setItem(SESSION_STORAGE_KEY, key);
  }
  return key;
}

export function clearSessionKey(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
}

/**
 * All cart/checkout calls go through the storefront's same-origin proxy at
 * /api/* so they automatically inherit the host-based tenant resolution.
 * See src/app/api/[...path]/route.ts.
 */
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status} ${text}`);
  }
  return res.json() as Promise<T>;
}

export const cartApi = {
  get(sessionKey: string) {
    return call<CartDto>(`/cart?sessionKey=${encodeURIComponent(sessionKey)}`);
  },
  add(sessionKey: string, variantId: string, quantity = 1) {
    return call<CartDto>('/cart/items', {
      method: 'POST',
      body: JSON.stringify({ sessionKey, variantId, quantity }),
    });
  },
  setQty(sessionKey: string, variantId: string, quantity: number) {
    return call<CartDto>(`/cart/items/${variantId}`, {
      method: 'PATCH',
      body: JSON.stringify({ sessionKey, quantity }),
    });
  },
  remove(sessionKey: string, variantId: string) {
    return call<CartDto>(`/cart/items/${variantId}?sessionKey=${encodeURIComponent(sessionKey)}`, {
      method: 'DELETE',
    });
  },
};

export const deliveryApi = {
  pickupSlots() {
    return call<DeliverySlotDto[]>('/delivery/slots?type=pickup');
  },
};

export const ordersApi = {
  checkoutPickup(input: PlacePickupOrderInput) {
    return call<OrderWithPaymentDto>('/orders/checkout-pickup', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  get(id: string) {
    return call<OrderDto>(`/orders/${id}`);
  },
};
