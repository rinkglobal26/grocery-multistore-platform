import type { OrderStatusDto } from '@groceryos/types';

/**
 * Status state machine. Only the transitions listed here are allowed.
 * Pickup orders skip `out_for_delivery`. Delivery orders include it.
 */
const PICKUP_TRANSITIONS: Record<OrderStatusDto, OrderStatusDto[]> = {
  pending_payment: ['confirmed', 'cancelled'],
  confirmed: ['picking', 'cancelled'],
  picking: ['packed', 'cancelled'],
  packed: ['ready', 'cancelled'],
  ready: ['delivered', 'cancelled'],
  out_for_delivery: [], // n/a for pickup
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
};

const DELIVERY_TRANSITIONS: Record<OrderStatusDto, OrderStatusDto[]> = {
  ...PICKUP_TRANSITIONS,
  ready: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
};

export function canTransition(
  fulfillmentType: 'pickup' | 'delivery' | 'curbside',
  from: OrderStatusDto,
  to: OrderStatusDto,
): boolean {
  const map = fulfillmentType === 'delivery' ? DELIVERY_TRANSITIONS : PICKUP_TRANSITIONS;
  return map[from]?.includes(to) ?? false;
}

export function nextStatuses(
  fulfillmentType: 'pickup' | 'delivery' | 'curbside',
  from: OrderStatusDto,
): OrderStatusDto[] {
  const map = fulfillmentType === 'delivery' ? DELIVERY_TRANSITIONS : PICKUP_TRANSITIONS;
  return map[from] ?? [];
}
