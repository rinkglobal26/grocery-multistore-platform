import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { StoresService } from './stores.service';
import { StaffOnly } from '../../common/auth/staff-only.guard';

const OnboardBody = z.object({
  returnUrl: z.string().url(),
});

const SetPaymentMethodsBody = z.object({
  payAtPickup: z.boolean(),
  card: z.boolean(),
});

@Controller('stores')
export class StoresController {
  constructor(private readonly stores: StoresService) {}

  // Public — the storefront uses this to render branding + payment options.
  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.stores.getBySlug(slug);
  }

  // ---- Admin: Stripe Connect ----
  @Post('stripe/onboarding')
  @StaffOnly()
  startOnboarding(@Body() body: unknown) {
    const parsed = OnboardBody.parse(body);
    return this.stores.startStripeOnboarding(parsed.returnUrl);
  }

  @Get('stripe/status')
  @StaffOnly()
  status() {
    return this.stores.getStripeStatus();
  }

  @Post('stripe/payment-methods')
  @StaffOnly()
  setPaymentMethods(@Body() body: unknown) {
    const parsed = SetPaymentMethodsBody.parse(body);
    return this.stores.setPaymentMethods(parsed);
  }
}
