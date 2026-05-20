import type { ProductCardDto } from '@groceryos/types';
import { Badge } from './badge';
import { PriceTag } from './price-tag';

export function ProductCard({
  product,
  href,
}: {
  product: ProductCardDto;
  href: string;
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
          <a
            href={href}
            aria-disabled={!product.inStock}
            className={
              'inline-flex items-center justify-center rounded-brand px-3 py-1.5 text-sm font-medium transition ' +
              (product.inStock
                ? 'bg-primary text-primary-fg hover:opacity-90'
                : 'border border-border bg-transparent text-surface-fg/50 pointer-events-none')
            }
          >
            {product.inStock ? 'View' : 'Out'}
          </a>
        </div>
      </div>
    </article>
  );
}
