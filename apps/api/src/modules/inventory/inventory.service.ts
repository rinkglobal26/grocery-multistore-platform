import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import type { InventoryItemDto, InventoryAdjustmentReason } from '@groceryos/types';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
  ) {}

  async list(opts: { lowStockOnly?: boolean } = {}): Promise<InventoryItemDto[]> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const variants = await tx.productVariant.findMany({
        include: {
          product: true,
          inventoryLevels: true,
        },
        orderBy: { product: { name: 'asc' } },
      });

      return variants
        .map((v) => {
          const lvl = v.inventoryLevels[0];
          const onHand = lvl?.quantityOnHand ?? 0;
          const reserved = lvl?.quantityReserved ?? 0;
          const threshold = lvl?.lowStockThreshold ?? 5;
          const available = onHand - reserved;
          const isLow = available <= threshold;
          const item: InventoryItemDto = {
            variantId: v.id,
            productId: v.productId,
            productName: v.product.name,
            variantName: v.name,
            sku: v.sku,
            imageUrl: v.product.imageUrls?.[0] ?? null,
            quantityOnHand: onHand,
            quantityReserved: reserved,
            lowStockThreshold: threshold,
            isLowStock: isLow,
            isOutOfStock: available <= 0,
          };
          return item;
        })
        .filter((i) => (opts.lowStockOnly ? i.isLowStock : true));
    });
  }

  async adjust(
    variantId: string,
    delta: number,
    reason: InventoryAdjustmentReason,
    actorUserId?: string,
  ): Promise<InventoryItemDto> {
    if (!Number.isInteger(delta) || delta === 0) {
      throw new BadRequestException('delta must be a non-zero integer');
    }
    const { storeId } = this.tenant.require();

    return this.prisma.withTenant(storeId, async (tx) => {
      const variant = await tx.productVariant.findUnique({
        where: { id: variantId },
        include: { product: true, inventoryLevels: true },
      });
      if (!variant) throw new NotFoundException('variant');

      // Ensure a level row exists for 'main' location.
      let lvl = variant.inventoryLevels[0];
      if (!lvl) {
        lvl = await tx.inventoryLevel.create({
          data: {
            storeId,
            variantId,
            locationId: 'main',
            quantityOnHand: 0,
            quantityReserved: 0,
          },
        });
      }

      const newQty = lvl.quantityOnHand + delta;
      if (newQty < 0) {
        throw new BadRequestException(
          `Adjustment would make stock negative (current ${lvl.quantityOnHand}, delta ${delta})`,
        );
      }

      await tx.inventoryLevel.update({
        where: { id: lvl.id },
        data: { quantityOnHand: newQty },
      });
      await tx.inventoryAdjustment.create({
        data: {
          storeId,
          variantId,
          delta,
          reason,
          source: 'user',
          userId: actorUserId,
        },
      });

      const updated = await tx.productVariant.findUnique({
        where: { id: variantId },
        include: { product: true, inventoryLevels: true },
      });
      const u = updated!;
      const ul = u.inventoryLevels[0]!;
      const available = ul.quantityOnHand - ul.quantityReserved;
      return {
        variantId: u.id,
        productId: u.productId,
        productName: u.product.name,
        variantName: u.name,
        sku: u.sku,
        imageUrl: u.product.imageUrls?.[0] ?? null,
        quantityOnHand: ul.quantityOnHand,
        quantityReserved: ul.quantityReserved,
        lowStockThreshold: ul.lowStockThreshold,
        isLowStock: available <= ul.lowStockThreshold,
        isOutOfStock: available <= 0,
      };
    });
  }
}
