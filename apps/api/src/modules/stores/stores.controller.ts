import { Controller, Get, Param } from '@nestjs/common';
import { StoresService } from './stores.service';

@Controller('stores')
export class StoresController {
  constructor(private readonly stores: StoresService) {}

  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.stores.getBySlug(slug);
  }
}
