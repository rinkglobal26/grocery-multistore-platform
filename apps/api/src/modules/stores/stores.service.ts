import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import { StripeService } from '../payments/stripe.service';
import type {
  StoreDto,
  StoreBrandingDto,
  StripeStatusDto,
  StripeOnboardingLinkDto,
} from '@groceryos/types';

const DEFAULT_BRANDING: StoreBrandingDto = {
  colors: {
    primary: '32 32 32',
    primaryFg: '255 255 255',
    accent: '212 134 56',
    accentFg: '255 255 255',
    surface: '255 255 255',
    surfaceFg: '32 32 32',
    surfaceMuted: '245 245 245',
    border: '220 220 220',
  },
  fonts: { display: 'Inter', sans: 'Inter' },
  radius: '0.5rem',
  heroStyle: 'minimal',
};

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
    private readonly stripe: StripeService,
  ) {}

  async getBySlug(slug: string): Promise<StoreDto> {
    const store = await this.prisma.store.findUnique({
      where: { slug },
      include: { modules: true },
    });
    if (!store) throw new NotFoundException();
    return this.toDto(store);
  }

  private toDto(store: any): StoreDto {
    const branding = { ...DEFAULT_BRANDING, ...(store.brandingJson ?? {}) } as StoreBrandingDto;
    const settings = (store.settingsJson ?? {}) as any;
    const payAtPickup = settings.acceptPayAtPickup !== false; // default true
    const card = settings.acceptCardPayments === true && !!store.stripeAccountId;
    return {
      id: store.id,
      slug: store.slug,
      name: store.name,
      timezone: store.timezone,
      currency: store.currency,
      branding,
      enabledModules: (store.modules ?? [])
        .filter((m: any) => m.enabled)
        .map((m: any) => m.moduleKey),
      paymentMethods: { payAtPickup, card },
    };
  }

  // -------------------------------------------------------------------------
  // Stripe Connect — admin-only
  // -------------------------------------------------------------------------

  /**
   * Start or resume Stripe Connect Express onboarding for the current store.
   * Creates the connected account on first call, then issues a fresh
   * AccountLink each time (links expire after a few minutes).
   */
  async startStripeOnboarding(returnUrl: string): Promise<StripeOnboardingLinkDto> {
    const { storeId } = this.tenant.require();
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!store) throw new NotFoundException();

    const stripe = this.stripe.client();
    let accountId = store.stripeAccountId;

    if (!accountId) {
      const account = await stripe.accounts.create({
        type: 'express',
        country: store.currency === 'USD' ? 'US' : undefined,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        metadata: { storeId: store.id, storeSlug: store.slug },
      });
      accountId = account.id;
      await this.prisma.store.update({
        where: { id: store.id },
        data: { stripeAccountId: accountId },
      });
    }

    const link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: returnUrl,
      return_url: returnUrl,
      type: 'account_onboarding',
    });

    return {
      url: link.url,
      expiresAt: new Date(link.expires_at * 1000).toISOString(),
    };
  }

  async getStripeStatus(): Promise<StripeStatusDto> {
    const { storeId } = this.tenant.require();
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!store) throw new NotFoundException();

    const settings = (store.settingsJson ?? {}) as any;
    const acceptCard = settings.acceptCardPayments === true;

    if (!store.stripeAccountId || !this.stripe.isConfigured) {
      return {
        connected: false,
        accountId: store.stripeAccountId,
        chargesEnabled: false,
        payoutsEnabled: false,
        detailsSubmitted: false,
        requirementsDue: [],
        paymentMode: acceptCard ? 'stripe' : 'pay_at_pickup',
      };
    }

    const stripe = this.stripe.client();
    const account = await stripe.accounts.retrieve(store.stripeAccountId);

    return {
      connected: true,
      accountId: store.stripeAccountId,
      chargesEnabled: account.charges_enabled ?? false,
      payoutsEnabled: account.payouts_enabled ?? false,
      detailsSubmitted: account.details_submitted ?? false,
      requirementsDue: (account.requirements?.currently_due as string[]) ?? [],
      paymentMode: acceptCard ? 'stripe' : 'pay_at_pickup',
    };
  }

  /**
   * Toggle which payment methods this store accepts at checkout.
   * Enabling card requires Stripe to be connected and chargesEnabled.
   */
  async setPaymentMethods(input: {
    payAtPickup: boolean;
    card: boolean;
  }): Promise<StripeStatusDto> {
    const { storeId } = this.tenant.require();
    const store = await this.prisma.store.findUnique({ where: { id: storeId } });
    if (!store) throw new NotFoundException();

    if (input.card) {
      if (!store.stripeAccountId) {
        throw new ConflictException('Connect Stripe before enabling card payments');
      }
      if (this.stripe.isConfigured) {
        const stripe = this.stripe.client();
        const account = await stripe.accounts.retrieve(store.stripeAccountId);
        if (!account.charges_enabled) {
          throw new ConflictException(
            'Stripe onboarding is incomplete — charges are not enabled yet',
          );
        }
      }
    }

    if (!input.card && !input.payAtPickup) {
      throw new ConflictException('At least one payment method must be enabled');
    }

    const settings = (store.settingsJson ?? {}) as any;
    await this.prisma.store.update({
      where: { id: store.id },
      data: {
        settingsJson: {
          ...settings,
          acceptPayAtPickup: input.payAtPickup,
          acceptCardPayments: input.card,
        },
      },
    });

    return this.getStripeStatus();
  }
}
