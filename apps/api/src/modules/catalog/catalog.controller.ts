import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CatalogService } from './catalog.service';
import { StaffOnly } from '../../common/auth/staff-only.guard';

const UnitEnum = z.enum(['each', 'lb', 'oz', 'kg', 'g', 'pack']);

const CreateBody = z.object({
  name: z.string().min(1).max(200),
  slug: z.string().min(1).max(60).optional(),
  sku: z.string().min(1).max(60),
  description: z.string().optional(),
  brand: z.string().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  unitOfMeasure: UnitEnum,
  imageUrls: z.array(z.string().url()).optional(),
  tags: z.array(z.string()).optional(),
  allergens: z.array(z.string()).optional(),
  priceCents: z.number().int().min(0),
  compareAtPriceCents: z.number().int().min(0).nullable().optional(),
  initialStock: z.number().int().min(0).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
});

const UpdateBody = CreateBody.partial().extend({
  status: z.enum(['draft', 'active', 'archived']).optional(),
});

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  // -------- public, customer-facing --------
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

  // -------- admin-facing --------
  @Get('admin/products')
  @StaffOnly()
  adminList(@Query('includeArchived') ia?: string) {
    return this.catalog.adminList({ includeArchived: ia === '1' || ia === 'true' });
  }

  @Get('admin/products/:id')
  @StaffOnly()
  adminGet(@Param('id') id: string) {
    return this.catalog.adminGet(id);
  }

  @Post('admin/products')
  @StaffOnly()
  create(@Body() body: unknown) {
    const parsed = CreateBody.parse(body);
    return this.catalog.createProduct(parsed);
  }

  @Patch('admin/products/:id')
  @StaffOnly()
  update(@Param('id') id: string, @Body() body: unknown) {
    const parsed = UpdateBody.parse(body);
    return this.catalog.updateProduct(id, parsed);
  }

  @Delete('admin/products/:id')
  @StaffOnly()
  archive(@Param('id') id: string) {
    return this.catalog.archiveProduct(id);
  }
}
