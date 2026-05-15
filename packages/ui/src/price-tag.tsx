import type { MoneyDto } from '@groceryos/types';
import { formatMoney } from './format';

export function PriceTag({
  price,
  compareAt,
  unitOfMeasure,
}: {
  price: MoneyDto;
  compareAt?: MoneyDto | null;
  unitOfMeasure?: string;
}) {
  const onSale = compareAt && compareAt.cents > price.cents;
  return (
    <div className="flex items-baseline gap-2">
      <span className={onSale ? 'text-accent font-semibold' : 'text-surface-fg font-semibold'}>
        {formatMoney(price)}
      </span>
      {onSale && (
        <span className="text-xs text-surface-fg/60 line-through">{formatMoney(compareAt!)}</span>
      )}
      {unitOfMeasure && unitOfMeasure !== 'each' && (
        <span className="text-xs text-surface-fg/60">/ {unitOfMeasure}</span>
      )}
    </div>
  );
}
