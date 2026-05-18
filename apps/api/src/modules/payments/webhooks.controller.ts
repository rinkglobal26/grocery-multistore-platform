import { Controller, Headers, Post, Req, BadRequestException } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { PaymentsService } from './payments.service';

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('stripe')
  async stripe(@Req() req: FastifyRequest, @Headers('stripe-signature') signature?: string) {
    if (!signature) throw new BadRequestException('Missing stripe-signature header');
    const raw = (req as any).rawBody as Buffer | undefined;
    if (!raw) throw new BadRequestException('Raw body unavailable — server misconfigured');
    return this.payments.handleWebhook(raw, signature);
  }
}
