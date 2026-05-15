import { Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  categories() {
    return this.catalog.listCategories();
  }

  @Get('products')
  products(
    @Query('category') category?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ) {
    return this.catalog.listProducts({
      categorySlug: category,
      q,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get('products/:slug')
  product(@Param('slug') slug: string) {
    return this.catalog.getProduct(slug);
  }
}
