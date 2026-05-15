import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import type { CartDto, CartLineDto, SubstitutionPrefDto } from '@groceryos/types';

const CART_TTL_MIN = 60 * 24 * 7; // 7 days

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
  ) {}

  private expiry(): Date {
    return new Date(Date.now() + CART_TTL_MIN * 60_000);
  }

  /** Get (or create-on-the-fly) the cart for a session key, fully shaped for UI. */
  async getOrCreate(sessionKey: string): Promise<CartDto> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      let cart = await tx.cart.findFirst({ where: { sessionKey } });
      if (!cart) {
        cart = await tx.cart.create({
          data: { storeId, sessionKey, expiresAt: this.expiry() },
        });
      }
      return this.shape(tx, cart.id, sessionKey);
    });
  }

  async addItem(sessionKey: string, variantId: string, quantity: number): Promise<CartDto> {
    if (quantity <= 0) throw new BadRequestException('quantity must be > 0');
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      let cart = await tx.cart.findFirst({ where: { sessionKey } });
      if (!cart) {
        cart = await tx.cart.create({
          data: { storeId, sessionKey, expiresAt: this.expiry() },
        });
      }
      const variant = await tx.productVariant.findUnique({ where: { id: variantId } });
      if (!variant) throw new NotFoundException('variant');

      await tx.cartItem.upsert({
        where: { cartId_variantId: { cartId: cart.id, variantId } },
        update: { quantity: { increment: quantity } },
        create: { cartId: cart.id, variantId, quantity },
      });

      return this.shape(tx, cart.id, sessionKey);
    });
  }

  async setQuantity(sessionKey: string, variantId: string, quantity: number): Promise<CartDto> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const cart = await tx.cart.findFirst({ where: { sessionKey } });
      if (!cart) throw new NotFoundException('cart');
      if (quantity <= 0) {
        await tx.cartItem
          .delete({ where: { cartId_variantId: { cartId: cart.id, variantId } } })
          .catch(() => null);
      } else {
        await tx.cartItem.update({
          where: { cartId_variantId: { cartId: cart.id, variantId } },
          data: { quantity },
        });
      }
      return this.shape(tx, cart.id, sessionKey);
    });
  }

  async removeItem(sessionKey: string, variantId: string): Promise<CartDto> {
    return this.setQuantity(sessionKey, variantId, 0);
  }

  /** Build the wire-shape CartDto, including stock availability per line. */
  private async shape(tx: any, cartId: string, sessionKey: string): Promise<CartDto> {
    const items = await tx.cartItem.findMany({
      where: { cartId },
      include: {
        variant: {
          include: {
            product: true,
            inventoryLevels: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const lines: CartLineDto[] = items.map((it: any) => {
      const onHand = (it.variant.inventoryLevels ?? []).reduce(
        (s: number, lvl: any) => s + (lvl.quantityOnHand - lvl.quantityReserved),
        0,
      );
      return {
        id: it.id,
        variantId: it.variantId,
        productSlug: it.variant.product.slug,
        productName: it.variant.product.name,
        variantName: it.variant.name,
        imageUrl: it.variant.product.imageUrls?.[0] ?? null,
        unitPrice: { cents: it.variant.priceCents, currency: 'USD' },
        quantity: it.quantity,
        lineTotal: { cents: it.variant.priceCents * it.quantity, currency: 'USD' },
        substitutionPref: it.substitutionPref as SubstitutionPrefDto,
        inStock: onHand > 0,
        maxAvailable: onHand,
      };
    });

    const subtotal = lines.reduce((s, l) => s + l.lineTotal.cents, 0);
    const itemCount = lines.reduce((s, l) => s + l.quantity, 0);

    return {
      id: cartId,
      sessionKey,
      items: lines,
      subtotal: { cents: subtotal, currency: 'USD' },
      itemCount,
    };
  }
}
