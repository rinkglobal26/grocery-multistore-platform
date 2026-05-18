import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import { StripeService } from './stripe.service';
import type Stripe from 'stripe';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
    private readonly stripe: StripeService,
  ) {}

  /**
   * Create a PaymentIntent on the store's connected Stripe account.
   * Direct charge: the connected account is the merchant of record; the
   * platform takes an application_fee.
   */
  async createPaymentIntentForOrder(orderId: string): Promise<{ clientSecret: string }> {
    const { storeId } = this.tenant.require();

    const order = await this.prisma.withTenant(storeId, async (tx) =>
      tx.order.findUnique({ where: { id: orderId } }),
    );
    if (!order) throw new NotFoundException('order');
    if (order.status !== 'pending_payment') {
      throw new BadRequestException(`Order is not pending payment (${order.status})`);
    }

    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!store?.stripeAccountId) {
      throw new ServiceUnavailableException(
        'Store has not completed Stripe onboarding',
      );
    }

    const stripe = this.stripe.client();
    const pi = await stripe.paymentIntents.create(
      {
        amount: order.totalCents,
        currency: store.currency.toLowerCase(),
        application_fee_amount: this.stripe.computeApplicationFee(order.totalCents),
        automatic_payment_methods: { enabled: true },
        metadata: {
          orderId: order.id,
          orderNumber: order.number,
          storeId: store.id,
          storeSlug: store.slug,
        },
        description: `Order ${order.number}`,
      },
      { stripeAccount: store.stripeAccountId },
    );

    // Persist a payment row in pending state. We update it on webhook.
    await this.prisma.withTenant(storeId, (tx) =>
      tx.payment.upsert({
        where: { id: pi.id },
        update: {},
        create: {
          id: pi.id,
          orderId: order.id,
          provider: 'stripe',
          providerPaymentId: pi.id,
          amountCents: order.totalCents,
          status: 'pending',
        },
      }),
    );

    return { clientSecret: pi.client_secret! };
  }

  /**
   * Webhook entrypoint. We verify the signature, then route the event.
   * Connect events arrive on the platform endpoint with `event.account`
   * set — we use that to find the store and scope the DB transaction.
   */
  async handleWebhook(rawBody: Buffer, signature: string): Promise<{ ok: true }> {
    const secret = this.stripe.webhookSecret;
    if (!secret) {
      throw new ServiceUnavailableException('STRIPE_WEBHOOK_SECRET is not configured');
    }
    const stripe = this.stripe.client();

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, secret);
    } catch (err) {
      this.logger.warn(`Invalid webhook signature: ${(err as Error).message}`);
      throw new BadRequestException('Invalid signature');
    }

    const connectedAccountId = event.account ?? null;

    switch (event.type) {
      case 'payment_intent.succeeded':
        await this.onPaymentSucceeded(event.data.object as Stripe.PaymentIntent, connectedAccountId);
        break;
      case 'payment_intent.payment_failed':
      case 'payment_intent.canceled':
        await this.onPaymentFailed(event.data.object as Stripe.PaymentIntent, connectedAccountId);
        break;
      case 'account.updated':
        await this.onAccountUpdated(event.data.object as Stripe.Account);
        break;
      default:
        this.logger.debug(`Ignoring event ${event.type}`);
    }

    return { ok: true };
  }

  private async resolveOrder(pi: Stripe.PaymentIntent, accountId: string | null) {
    const orderId = pi.metadata?.orderId;
    if (!orderId) return null;

    // Find via store first — connect events arrive with account = connected acct.
    const store = accountId
      ? await this.prisma.store.findFirst({ where: { stripeAccountId: accountId } })
      : null;
    if (!store) return null;

    return { store, orderId };
  }

  private async onPaymentSucceeded(pi: Stripe.PaymentIntent, accountId: string | null) {
    const found = await this.resolveOrder(pi, accountId);
    if (!found) return;
    const { store, orderId } = found;

    await this.prisma.withTenant(store.id, async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order || order.status !== 'pending_payment') return;

      await tx.order.update({
        where: { id: orderId },
        data: { status: 'confirmed', placedAt: order.placedAt ?? new Date() },
      });
      await tx.payment.upsert({
        where: { id: pi.id },
        update: { status: 'succeeded' },
        create: {
          id: pi.id,
          orderId: order.id,
          provider: 'stripe',
          providerPaymentId: pi.id,
          amountCents: pi.amount,
          status: 'succeeded',
        },
      });
    });
    this.logger.log(`Order ${orderId} payment succeeded (${pi.id})`);
  }

  private async onPaymentFailed(pi: Stripe.PaymentIntent, accountId: string | null) {
    const found = await this.resolveOrder(pi, accountId);
    if (!found) return;
    const { store, orderId } = found;

    await this.prisma.withTenant(store.id, async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });
      if (!order) return;
      if (order.status === 'cancelled' || order.status === 'confirmed') return;

      // Restore stock and free the slot.
      for (const line of order.items) {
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
            storeId: store.id,
            variantId: line.variantId,
            delta: line.quantity,
            reason: 'manual',
            source: 'payment_failed',
          },
        });
      }
      if (order.slotId) {
        await tx.deliverySlot.update({
          where: { id: order.slotId },
          data: { booked: { decrement: 1 } },
        });
      }
      await tx.order.update({
        where: { id: orderId },
        data: { status: 'cancelled' },
      });
      await tx.payment.upsert({
        where: { id: pi.id },
        update: { status: 'failed' },
        create: {
          id: pi.id,
          orderId: order.id,
          provider: 'stripe',
          providerPaymentId: pi.id,
          amountCents: pi.amount,
          status: 'failed',
        },
      });
    });
    this.logger.log(`Order ${orderId} payment failed → cancelled`);
  }

  private async onAccountUpdated(account: Stripe.Account) {
    // Mark the store's onboarding-status snapshot for the admin to read.
    // We don't change paymentMode here — that's a deliberate admin action.
    await this.prisma.store.updateMany({
      where: { stripeAccountId: account.id },
      data: {
        settingsJson: {
          // shallow merge would be nicer; for the slice we just record the flag
          stripeChargesEnabled: account.charges_enabled,
          stripePayoutsEnabled: account.payouts_enabled,
          stripeDetailsSubmitted: account.details_submitted,
        } as any,
      },
    });
  }
}
