import { Controller, Get } from '@nestjs/common';
import { StorefrontService } from './storefront.service';

@Controller('storefront')
export class StorefrontController {
  constructor(private readonly sf: StorefrontService) {}

  @Get('home')
  home() {
    return this.sf.getHome();
  }
}
