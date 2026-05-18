import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { InventoryService } from './inventory.service';

const AdjustBody = z.object({
  delta: z.number().int(),
  reason: z.enum(['received', 'sold', 'shrink', 'transfer', 'manual', 'pos_sync']),
});

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  list(@Query('low') low?: string) {
    return this.inventory.list({ lowStockOnly: low === '1' || low === 'true' });
  }

  @Post(':variantId/adjust')
  adjust(@Param('variantId') variantId: string, @Body() body: unknown) {
    const p = AdjustBody.parse(body);
    return this.inventory.adjust(variantId, p.delta, p.reason);
  }
}
