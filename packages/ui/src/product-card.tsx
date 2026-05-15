import type { ProductCardDto } from '@groceryos/types';
import { Badge } from './badge';
import { PriceTag } from './price-tag';
import { Button } from './button';

export function ProductCard({
  product,
  href,
  onAdd,
}: {
  product: ProductCardDto;
  href: string;
  onAdd?: (id: string) => void;
}) {
  const onSale = product.compareAtPrice && product.compareAtPrice.cents > product.price.cents;

  return (
    <article className="group flex flex-col rounded-brand overflow-hidden bg-surface border border-border hover:border-primary/50 transition-colors">
      <a href={href} className="block aspect-square bg-surface-muted overflow-hidden">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.name}
            className="h-full w-full object-cover group-hover:scale-105 transition-transform"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-surface-fg/30 text-xs">
            no image
          </div>
        )}
      </a>
      <div className="p-3 flex flex-col gap-2 flex-1">
        <div className="flex flex-wrap gap-1">
          {onSale && <Badge tone="sale">Sale</Badge>}
          {product.tags.includes('organic') && <Badge tone="organic">Organic</Badge>}
          {product.tags.includes('local') && <Badge tone="local">Local</Badge>}
        </div>
        <a href={href} className="text-sm font-medium leading-snug hover:underline line-clamp-2">
          {product.name}
        </a>
        {product.brand && <div className="text-xs text-surface-fg/60">{product.brand}</div>}
        <div className="mt-auto pt-2 flex items-center justify-between">
          <PriceTag
            price={product.price}
            compareAt={product.compareAtPrice}
            unitOfMeasure={product.unitOfMeasure}
          />
          <Button
            size="sm"
            variant={product.inStock ? 'primary' : 'outline'}
            disabled={!product.inStock}
            onClick={() => onAdd?.(product.id)}
          >
            {product.inStock ? 'Add' : 'Out'}
          </Button>
        </div>
      </div>
    </article>
  );
}
