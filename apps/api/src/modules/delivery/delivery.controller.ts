import { Controller, Get, Query } from '@nestjs/common';
import { RequiresModule } from '../../common/tenant/requires-module.decorator';
import { DeliveryService } from './delivery.service';

@Controller('delivery')
@RequiresModule('delivery-pickup')
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @Get('slots')
  slots(@Query('type') type?: 'pickup' | 'delivery' | 'curbside') {
    return this.delivery.listSlots(type);
  }
}
