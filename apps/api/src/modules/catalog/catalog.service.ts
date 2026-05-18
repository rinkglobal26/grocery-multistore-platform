import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import type {
  CategoryDto,
  ProductCardDto,
  ProductDetailDto,
  AdminProductDto,
  CreateProductInput,
  UpdateProductInput,
} from '@groceryos/types';

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
  ) {}

  // ---------------------------------------------------------------------
  // Customer-facing reads
  // ---------------------------------------------------------------------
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

  // ---------------------------------------------------------------------
  // Admin-facing reads
  // ---------------------------------------------------------------------
  async adminList(opts: { includeArchived?: boolean } = {}): Promise<AdminProductDto[]> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const rows = await tx.product.findMany({
        where: opts.includeArchived ? {} : { status: { not: 'archived' } },
        orderBy: { updatedAt: 'desc' },
        include: {
          variants: { where: { isDefault: true }, include: { inventoryLevels: true } },
        },
      });
      return rows.map((p) => this.toAdminDto(p));
    });
  }

  async adminGet(id: string): Promise<AdminProductDto> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const p = await tx.product.findUnique({
        where: { id },
        include: {
          variants: { where: { isDefault: true }, include: { inventoryLevels: true } },
        },
      });
      if (!p || p.storeId !== storeId) throw new NotFoundException();
      return this.toAdminDto(p);
    });
  }

  // ---------------------------------------------------------------------
  // Admin write
  // ---------------------------------------------------------------------
  async createProduct(input: CreateProductInput): Promise<AdminProductDto> {
    if (input.priceCents < 0) throw new BadRequestException('Price must be ≥ 0');
    const { storeId } = this.tenant.require();
    const slug = input.slug ? slugify(input.slug) : slugify(input.name);
    if (!slug) throw new BadRequestException('Could not derive a slug from name');

    return this.prisma.withTenant(storeId, async (tx) => {
      // Slug collision check
      const dupe = await tx.product.findUnique({
        where: { storeId_slug: { storeId, slug } },
      });
      if (dupe) throw new ConflictException(`Slug "${slug}" already exists`);

      const product = await tx.product.create({
        data: {
          storeId,
          categoryId: input.categoryId ?? null,
          sku: input.sku,
          slug,
          name: input.name,
          description: input.description ?? null,
          brand: input.brand ?? null,
          unitOfMeasure: input.unitOfMeasure,
          imageUrls: input.imageUrls ?? [],
          tags: input.tags ?? [],
          allergens: input.allergens ?? [],
          status: 'active',
        },
      });

      const variant = await tx.productVariant.create({
        data: {
          productId: product.id,
          storeId,
          name: 'Default',
          sku: input.sku,
          priceCents: input.priceCents,
          compareAtPriceCents: input.compareAtPriceCents ?? null,
          isDefault: true,
        },
      });

      await tx.inventoryLevel.create({
        data: {
          storeId,
          variantId: variant.id,
          locationId: 'main',
          quantityOnHand: input.initialStock ?? 0,
          lowStockThreshold: input.lowStockThreshold ?? 5,
        },
      });

      if (input.initialStock && input.initialStock > 0) {
        await tx.inventoryAdjustment.create({
          data: {
            storeId,
            variantId: variant.id,
            delta: input.initialStock,
            reason: 'received',
            source: 'user',
          },
        });
      }

      const fresh = await tx.product.findUnique({
        where: { id: product.id },
        include: {
          variants: { where: { isDefault: true }, include: { inventoryLevels: true } },
        },
      });
      return this.toAdminDto(fresh!);
    });
  }

  async updateProduct(id: string, input: UpdateProductInput): Promise<AdminProductDto> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const existing = await tx.product.findUnique({
        where: { id },
        include: { variants: { where: { isDefault: true }, include: { inventoryLevels: true } } },
      });
      if (!existing || existing.storeId !== storeId) throw new NotFoundException();

      const newSlug = input.slug ? slugify(input.slug) : undefined;
      if (newSlug && newSlug !== existing.slug) {
        const dupe = await tx.product.findUnique({
          where: { storeId_slug: { storeId, slug: newSlug } },
        });
        if (dupe) throw new ConflictException(`Slug "${newSlug}" already exists`);
      }

      const productData: any = {};
      if (input.name !== undefined) productData.name = input.name;
      if (newSlug !== undefined) productData.slug = newSlug;
      if (input.sku !== undefined) productData.sku = input.sku;
      if (input.description !== undefined) productData.description = input.description;
      if (input.brand !== undefined) productData.brand = input.brand;
      if (input.categoryId !== undefined) productData.categoryId = input.categoryId;
      if (input.unitOfMeasure !== undefined) productData.unitOfMeasure = input.unitOfMeasure;
      if (input.imageUrls !== undefined) productData.imageUrls = input.imageUrls;
      if (input.tags !== undefined) productData.tags = input.tags;
      if (input.allergens !== undefined) productData.allergens = input.allergens;
      if (input.status !== undefined) productData.status = input.status;

      await tx.product.update({ where: { id }, data: productData });

      // Update default variant pricing
      const variant = existing.variants[0];
      if (variant && (input.priceCents !== undefined || input.compareAtPriceCents !== undefined || input.sku !== undefined)) {
        const variantData: any = {};
        if (input.priceCents !== undefined) variantData.priceCents = input.priceCents;
        if (input.compareAtPriceCents !== undefined) variantData.compareAtPriceCents = input.compareAtPriceCents;
        if (input.sku !== undefined) variantData.sku = input.sku;
        await tx.productVariant.update({ where: { id: variant.id }, data: variantData });
      }

      // Update threshold
      if (variant && input.lowStockThreshold !== undefined) {
        const lvl = variant.inventoryLevels[0];
        if (lvl) {
          await tx.inventoryLevel.update({
            where: { id: lvl.id },
            data: { lowStockThreshold: input.lowStockThreshold },
          });
        }
      }

      const fresh = await tx.product.findUnique({
        where: { id },
        include: { variants: { where: { isDefault: true }, include: { inventoryLevels: true } } },
      });
      return this.toAdminDto(fresh!);
    });
  }

  /**
   * Soft-delete: products are archived, never hard-deleted, because orders
   * and inventory adjustments reference their variants.
   */
  async archiveProduct(id: string): Promise<AdminProductDto> {
    return this.updateProduct(id, { status: 'archived' });
  }

  // ---------------------------------------------------------------------
  // Shape helpers
  // ---------------------------------------------------------------------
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

  private toAdminDto(p: any): AdminProductDto {
    const v = p.variants[0];
    const lvl = v?.inventoryLevels?.[0];
    return {
      id: p.id,
      slug: p.slug,
      sku: p.sku,
      name: p.name,
      description: p.description,
      brand: p.brand,
      categoryId: p.categoryId,
      unitOfMeasure: p.unitOfMeasure,
      imageUrls: p.imageUrls ?? [],
      tags: p.tags ?? [],
      allergens: p.allergens ?? [],
      status: p.status,
      defaultVariant: v
        ? {
            id: v.id,
            sku: v.sku,
            priceCents: v.priceCents,
            compareAtPriceCents: v.compareAtPriceCents,
          }
        : null,
      inventory: lvl
        ? {
            quantityOnHand: lvl.quantityOnHand,
            quantityReserved: lvl.quantityReserved,
            lowStockThreshold: lvl.lowStockThreshold,
          }
        : null,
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
