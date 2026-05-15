import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import type { CategoryDto, ProductCardDto, ProductDetailDto } from '@groceryos/types';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
  ) {}

  async listCategories(): Promise<CategoryDto[]> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const rows = await tx.category.findMany({
        orderBy: [{ position: 'asc' }, { name: 'asc' }],
      });
      return rows.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        imageUrl: c.imageUrl,
        parentId: c.parentId,
        position: c.position,
      }));
    });
  }

  async listProducts(opts: { categorySlug?: string; q?: string; limit?: number }): Promise<ProductCardDto[]> {
    const { storeId, storeSlug } = this.tenant.require();
    const limit = Math.min(opts.limit ?? 40, 100);

    return this.prisma.withTenant(storeId, async (tx) => {
      const category = opts.categorySlug
        ? await tx.category.findUnique({ where: { storeId_slug: { storeId, slug: opts.categorySlug } } })
        : null;

      const rows = await tx.product.findMany({
        where: {
          status: 'active',
          ...(category ? { categoryId: category.id } : {}),
          ...(opts.q ? { name: { contains: opts.q, mode: 'insensitive' } } : {}),
        },
        include: {
          variants: {
            where: { isDefault: true },
            include: { inventoryLevels: true },
          },
        },
        take: limit,
      });

      return rows
        .map((p) => this.toCard(p, storeSlug))
        .filter((c): c is ProductCardDto => c !== null);
    });
  }

  async getProduct(slug: string): Promise<ProductDetailDto> {
    const { storeId, storeSlug } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const p = await tx.product.findUnique({
        where: { storeId_slug: { storeId, slug } },
        include: {
          variants: { include: { inventoryLevels: true } },
        },
      });
      if (!p || p.status !== 'active') throw new NotFoundException();

      const defaultVariant = p.variants.find((v) => v.isDefault) ?? p.variants[0];
      if (!defaultVariant) throw new NotFoundException();

      const card = this.toCard(p, storeSlug);
      if (!card) throw new NotFoundException();

      return {
        ...card,
        description: p.description,
        imageUrls: p.imageUrls,
        allergens: p.allergens,
        variants: p.variants.map((v) => ({
          id: v.id,
          name: v.name,
          sku: v.sku,
          price: { cents: v.priceCents, currency: 'USD' },
          compareAtPrice: v.compareAtPriceCents
            ? { cents: v.compareAtPriceCents, currency: 'USD' }
            : null,
          inStock: this.variantInStock(v),
        })),
      };
    });
  }

  private toCard(p: any, _storeSlug: string): ProductCardDto | null {
    const v = p.variants.find((x: any) => x.isDefault) ?? p.variants[0];
    if (!v) return null;
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      imageUrl: p.imageUrls[0] ?? null,
      unitOfMeasure: p.unitOfMeasure,
      price: { cents: v.priceCents, currency: 'USD' },
      compareAtPrice: v.compareAtPriceCents
        ? { cents: v.compareAtPriceCents, currency: 'USD' }
        : null,
      inStock: this.variantInStock(v),
      tags: p.tags ?? [],
    };
  }

  private variantInStock(v: any): boolean {
    const total = (v.inventoryLevels ?? []).reduce(
      (sum: number, lvl: any) => sum + (lvl.quantityOnHand - lvl.quantityReserved),
      0,
    );
    return total > 0;
  }
}
