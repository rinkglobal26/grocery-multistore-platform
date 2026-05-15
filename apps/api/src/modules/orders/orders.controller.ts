import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { OrdersService } from './orders.service';
import type { OrderStatusDto } from '@groceryos/types';

const PlacePickupBody = z.object({
  sessionKey: z.string().min(1),
  slotId: z.string().uuid(),
  customer: z.object({
    email: z.string().email(),
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    phone: z.string().optional(),
  }),
  customerNote: z.string().optional(),
});

const AdvanceBody = z.object({
  to: z.enum([
    'pending_payment',
    'confirmed',
    'picking',
    'packed',
    'ready',
    'out_for_delivery',
    'delivered',
    'cancelled',
    'refunded',
  ]),
});

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  // Customer-facing
  @Post('checkout-pickup')
  checkoutPickup(@Body() body: unknown) {
    const parsed = PlacePickupBody.parse(body);
    return this.orders.placePickupOrder(parsed);
  }

  // Customer-facing (confirmation page) and admin-facing
  @Get(':id')
  getOne(@Param('id') id: string) {
    return this.orders.getById(id);
  }

  // Admin
  @Get()
  list(@Query('status') status?: string) {
    return this.orders.listForAdmin(status as OrderStatusDto | undefined);
  }

  // Admin
  @Post(':id/advance')
  advance(@Param('id') id: string, @Body() body: unknown) {
    const parsed = AdvanceBody.parse(body);
    return this.orders.advanceStatus(id, parsed.to);
  }
}
