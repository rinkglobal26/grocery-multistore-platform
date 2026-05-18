import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import { PaymentsService } from '../payments/payments.service';
import { StripeService } from '../payments/stripe.service';
import { generateOrderNumber } from './order-numbers';
import { canTransition } from './order-status';
import type {
  OrderDto,
  OrderLineDto,
  OrderStatusDto,
  OrderWithPaymentDto,
  PlacePickupOrderInput,
  PaymentMethodDto,
} from '@groceryos/types';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
    private readonly payments: PaymentsService,
    private readonly stripe: StripeService,
  ) {}

  // -------------------------------------------------------------------------
  // Place pickup order — dual-mode (pay-at-pickup OR card via Stripe Connect)
  // -------------------------------------------------------------------------
  async placePickupOrder(input: PlacePickupOrderInput): Promise<OrderWithPaymentDto> {
    const { storeId, storeSlug } = this.tenant.require();

    // Check store's accepted payment methods up-front so we can fail fast.
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!store) throw new NotFoundException('store');
    const settings = (store.settingsJson ?? {}) as any;
    const acceptPayAtPickup = settings.acceptPayAtPickup !== false; // default true
    const acceptCard = settings.acceptCardPayments === true && !!store.stripeAccountId;

    if (input.paymentMethod === 'pay_at_pickup' && !acceptPayAtPickup) {
      throw new BadRequestException('This store does not accept pay-at-pickup');
    }
    if (input.paymentMethod === 'card' && !acceptCard) {
      throw new BadRequestException(
        'This store is not yet set up for card payments. Choose pay-at-pickup.',
      );
    }

    const order = await this.prisma.withTenant(storeId, async (tx) => {
      // 1. Load cart
      const cart = await tx.cart.findFirst({
        where: { sessionKey: input.sessionKey },
        include: {
          items: {
            include: { variant: { include: { product: true, inventoryLevels: true } } },
          },
        },
      });
      if (!cart || cart.items.length === 0) {
        throw new BadRequestException('Cart is empty');
      }

      // 2. Slot
      const slot = await tx.deliverySlot.findUnique({ where: { id: input.slotId } });
      if (!slot) throw new NotFoundException('slot');
      if (slot.type !== 'pickup') throw new BadRequestException('Slot is not a pickup slot');
      if (slot.startsAt < new Date()) throw new BadRequestException('Slot is in the past');
      if (slot.booked >= slot.capacity) throw new ConflictException('Slot is full');

      // 3. Stock check
      for (const item of cart.items) {
        const onHand = item.variant.inventoryLevels.reduce(
          (s, lvl) => s + (lvl.quantityOnHand - lvl.quantityReserved),
          0,
        );
        if (onHand < item.quantity) {
          throw new ConflictException(
            `Not enough stock for ${item.variant.product.name}: have ${onHand}, need ${item.quantity}`,
          );
        }
      }

      // 4. Customer
      const customer = await tx.customer.upsert({
        where: {
          storeId_email: { storeId, email: input.customer.email.toLowerCase() },
        },
        update: {
          firstName: input.customer.firstName,
          lastName: input.customer.lastName,
          phone: input.customer.phone ?? null,
        },
        create: {
          storeId,
          email: input.customer.email.toLowerCase(),
          firstName: input.customer.firstName,
          lastName: input.customer.lastName,
          phone: input.customer.phone ?? null,
        },
      });

      // 5. Totals
      const subtotal = cart.items.reduce(
        (s, it) => s + it.variant.priceCents * it.quantity,
        0,
      );
      const taxRateBps = (settings.taxRateBps ?? 0) as number;
      const tax = Math.round((subtotal * taxRateBps) / 10000);
      const total = subtotal + tax;

      // 6. Create order
      // - Card: pending_payment, no placedAt yet (webhook will set it)
      // - Pay-at-pickup: confirmed immediately
      const initialStatus = input.paymentMethod === 'card' ? 'pending_payment' : 'confirmed';
      let created: any;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          created = await tx.order.create({
            data: {
              storeId,
              customerId: customer.id,
              number: generateOrderNumber(storeSlug),
              status: initialStatus,
              fulfillmentType: 'pickup',
              paymentMethod: input.paymentMethod === 'card' ? 'card' : 'pay_at_pickup',
              slotId: slot.id,
              subtotalCents: subtotal,
              taxCents: tax,
              deliveryFeeCents: 0,
              totalCents: total,
              customerNote: input.customerNote ?? null,
              placedAt: input.paymentMethod === 'card' ? null : new Date(),
              items: {
                create: cart.items.map((it) => ({
                  variantId: it.variantId,
                  quantity: it.quantity,
                  unitPriceCents: it.variant.priceCents,
                  productNameSnapshot: it.variant.product.name,
                })),
              },
            },
            include: this.orderInclude(),
          });
          break;
        } catch (e: any) {
          if (e.code !== 'P2002' || attempt === 2) throw e;
        }
      }
      if (!created) throw new Error('Could not generate unique order number');

      // 7. Reserve stock + slot (same for both modes — if payment fails we
      // restore them via webhook).
      for (const it of cart.items) {
        const lvl = it.variant.inventoryLevels[0];
        if (lvl) {
          await tx.inventoryLevel.update({
            where: { id: lvl.id },
            data: { quantityOnHand: { decrement: it.quantity } },
          });
        }
        await tx.inventoryAdjustment.create({
          data: {
            storeId,
            variantId: it.variantId,
            delta: -it.quantity,
            reason: 'sold',
            source: 'order',
          },
        });
      }
      await tx.deliverySlot.update({
        where: { id: slot.id },
        data: { booked: { increment: 1 } },
      });

      // 8. Clear cart
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      return created;
    });

    // 9. If card, mint a Stripe PaymentIntent on the connected account.
    if (input.paymentMethod === 'card') {
      const { clientSecret } = await this.payments.createPaymentIntentForOrder(order.id);
      return {
        order: this.toDto(order),
        payment: {
          clientSecret,
          publishableKey: this.stripe.publishableKey,
          stripeAccountId: store.stripeAccountId!,
        },
      };
    }

    return { order: this.toDto(order), payment: null };
  }

  // -------------------------------------------------------------------------
  // Read
  // -------------------------------------------------------------------------
  async getById(id: string): Promise<OrderDto> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: this.orderInclude(),
      });
      if (!order) throw new NotFoundException();
      return this.toDto(order);
    });
  }

  async listForAdmin(status?: OrderStatusDto): Promise<OrderDto[]> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const orders = await tx.order.findMany({
        where: status ? { status } : {},
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: this.orderInclude(),
      });
      return orders.map((o) => this.toDto(o));
    });
  }

  // -------------------------------------------------------------------------
  // State machine
  // -------------------------------------------------------------------------
  async advanceStatus(id: string, to: OrderStatusDto): Promise<OrderDto> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const current = await tx.order.findUnique({ where: { id } });
      if (!current) throw new NotFoundException();
      if (!canTransition(current.fulfillmentType as any, current.status as OrderStatusDto, to)) {
        throw new BadRequestException(
          `Cannot transition ${current.status} → ${to} for a ${current.fulfillmentType} order`,
        );
      }

      const data: any = { status: to };
      if (to === 'delivered') data.deliveredAt = new Date();

      // If cancelling a card order with a PI still pending, cancel the PI too.
      if (to === 'cancelled' && current.status !== 'cancelled') {
        const lines = await tx.orderItem.findMany({ where: { orderId: id } });
        for (const line of lines) {
          const lvl = await tx.inventoryLevel.findFirst({
            where: { variantId: line.variantId },
          });
          if (lvl) {
            await tx.inventoryLevel.update({
              where: { id: lvl.id },
              data: { quantityOnHand: { increment: line.quantity } },
            });
          }
          await tx.inventoryAdjustment.create({
            data: {
              storeId,
              variantId: line.variantId,
              delta: line.quantity,
              reason: 'manual',
              source: 'order_cancel',
            },
          });
        }
        if (current.slotId) {
          await tx.deliverySlot.update({
            where: { id: current.slotId },
            data: { booked: { decrement: 1 } },
          });
        }
      }

      const updated = await tx.order.update({
        where: { id },
        data,
        include: this.orderInclude(),
      });
      return this.toDto(updated);
    });
  }

  // -------------------------------------------------------------------------
  // Shape helpers
  // -------------------------------------------------------------------------
  private orderInclude() {
    return {
      items: true,
      customer: true,
      slot: true,
    } as const;
  }

  private toDto(o: any): OrderDto {
    const items: OrderLineDto[] = o.items.map((it: any) => ({
      id: it.id,
      productName: it.productNameSnapshot,
      variantName: '',
      quantity: it.quantity,
      unitPrice: { cents: it.unitPriceCents, currency: 'USD' },
      lineTotal: { cents: it.unitPriceCents * it.quantity, currency: 'USD' },
    }));
    return {
      id: o.id,
      number: o.number,
      status: o.status,
      fulfillmentType: o.fulfillmentType,
      paymentMethod: o.paymentMethod as PaymentMethodDto,
      slot: o.slot
        ? { id: o.slot.id, startsAt: o.slot.startsAt.toISOString(), endsAt: o.slot.endsAt.toISOString() }
        : null,
      customer: {
        id: o.customer.id,
        firstName: o.customer.firstName,
        lastName: o.customer.lastName,
        email: o.customer.email,
        phone: o.customer.phone,
      },
      subtotal: { cents: o.subtotalCents, currency: 'USD' },
      tax: { cents: o.taxCents, currency: 'USD' },
      deliveryFee: { cents: o.deliveryFeeCents, currency: 'USD' },
      total: { cents: o.totalCents, currency: 'USD' },
      items,
      customerNote: o.customerNote,
      internalNote: o.internalNote,
      createdAt: o.createdAt.toISOString(),
      placedAt: o.placedAt?.toISOString() ?? null,
      deliveredAt: o.deliveredAt?.toISOString() ?? null,
    };
  }
}
