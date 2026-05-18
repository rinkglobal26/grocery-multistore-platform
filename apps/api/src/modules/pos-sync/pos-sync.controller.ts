import { Controller, Get, Post } from '@nestjs/common';
import { RequiresModule } from '../../common/tenant/requires-module.decorator';
import { PosSyncService } from './pos-sync.service';

@Controller('pos-sync')
@RequiresModule('inventory-pos-sync')
export class PosSyncController {
  constructor(private readonly svc: PosSyncService) {}

  @Get('connections')
  list() {
    return this.svc.listConnections();
  }

  @Post('sync-now')
  sync() {
    return this.svc.syncNow();
  }
}
