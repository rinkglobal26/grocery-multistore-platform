import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CartService } from './cart.service';

const AddBody = z.object({
  sessionKey: z.string().min(1),
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(99),
});

const SetQtyBody = z.object({
  sessionKey: z.string().min(1),
  quantity: z.number().int().min(0).max(99),
});

@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  get(@Query('sessionKey') sessionKey: string) {
    return this.cart.getOrCreate(sessionKey);
  }

  @Post('items')
  add(@Body() body: unknown) {
    const p = AddBody.parse(body);
    return this.cart.addItem(p.sessionKey, p.variantId, p.quantity);
  }

  @Patch('items/:variantId')
  setQty(@Param('variantId') variantId: string, @Body() body: unknown) {
    const p = SetQtyBody.parse(body);
    return this.cart.setQuantity(p.sessionKey, variantId, p.quantity);
  }

  @Delete('items/:variantId')
  remove(@Param('variantId') variantId: string, @Query('sessionKey') sessionKey: string) {
    return this.cart.removeItem(sessionKey, variantId);
  }
}
