import type { MoneyDto } from '@groceryos/types';

export function formatMoney(m: MoneyDto, locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: m.currency,
  }).format(m.cents / 100);
}
