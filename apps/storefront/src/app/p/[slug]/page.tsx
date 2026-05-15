import { sf } from '@/lib/api';
import { PriceTag, Badge } from '@groceryos/ui';
import { AddToCartButton } from '@/components/add-to-cart-button';
import { notFound } from 'next/navigation';

export default async function ProductPage({ params }: { params: { slug: string } }) {
  const product = await sf.product(params.slug).catch(() => null);
  if (!product) notFound();

  // Default variant — the one we add to the cart.
  const defaultVariant = product.variants[0];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 grid md:grid-cols-2 gap-8">
      <div className="aspect-square rounded-brand bg-surface-muted overflow-hidden">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full" />
        )}
      </div>
      <div className="space-y-4">
        <div className="flex gap-2">
          {product.tags.includes('organic') && <Badge tone="organic">Organic</Badge>}
          {product.tags.includes('local') && <Badge tone="local">Local</Badge>}
          {product.compareAtPrice && <Badge tone="sale">Sale</Badge>}
        </div>
        {product.brand && <div className="text-sm text-surface-fg/60">{product.brand}</div>}
        <h1 className="font-display text-3xl">{product.name}</h1>
        <PriceTag
          price={product.price}
          compareAt={product.compareAtPrice}
          unitOfMeasure={product.unitOfMeasure}
        />
        {product.description && (
          <p className="text-surface-fg/80 leading-relaxed">{product.description}</p>
        )}
        {product.allergens.length > 0 && (
          <div className="text-sm">
            <span className="font-medium">Allergens: </span>
            {product.allergens.join(', ')}
          </div>
        )}
        {defaultVariant && (
          <AddToCartButton
            variantId={defaultVariant.id}
            inStock={product.inStock}
            size="lg"
          />
        )}
      </div>
    </div>
  );
}
