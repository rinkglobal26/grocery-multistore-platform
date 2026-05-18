import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import Stripe from 'stripe';

/**
 * Wraps the Stripe SDK so the rest of the app doesn't have to know whether
 * Stripe is configured. In development without STRIPE_SECRET_KEY set, every
 * Stripe-requiring call throws a clean ServiceUnavailable instead of
 * exploding at module init.
 */
@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  private readonly stripe: Stripe | null;

  /** Application-fee in basis points (2% by default). */
  readonly platformFeeBps: number;

  constructor() {
    const key = process.env.STRIPE_SECRET_KEY;
    this.platformFeeBps = Number(process.env.STRIPE_PLATFORM_FEE_BPS ?? '200');
    if (!key) {
      this.logger.warn(
        'STRIPE_SECRET_KEY is not set — Stripe Connect endpoints will return 503. ' +
          'Stores can still operate in pay_at_pickup mode.',
      );
      this.stripe = null;
    } else {
      this.stripe = new Stripe(key, { apiVersion: '2024-06-20' });
    }
  }

  get isConfigured(): boolean {
    return this.stripe !== null;
  }

  get publishableKey(): string {
    return process.env.STRIPE_PUBLISHABLE_KEY ?? '';
  }

  get webhookSecret(): string | null {
    return process.env.STRIPE_WEBHOOK_SECRET ?? null;
  }

  client(): Stripe {
    if (!this.stripe) {
      throw new ServiceUnavailableException(
        'Stripe is not configured on this environment. Set STRIPE_SECRET_KEY.',
      );
    }
    return this.stripe;
  }

  /** App-fee for a given subtotal+tax cents amount. Stripe rounds down. */
  computeApplicationFee(totalCents: number): number {
    return Math.floor((totalCents * this.platformFeeBps) / 10000);
  }
}
