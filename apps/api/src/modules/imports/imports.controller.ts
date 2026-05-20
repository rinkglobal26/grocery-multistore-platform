import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import type { FastifyRequest } from 'fastify';
import { ImportsService } from './imports.service';
import { StaffOnly } from '../../common/auth/staff-only.guard';

const FileSpec = z.object({
  filename: z.string().min(1).max(200),
  contentType: z.string().min(1).max(120),
  sizeBytes: z.number().int().min(0),
});

const CreateBody = z.object({
  storeName: z.string().min(1).max(120),
  contactName: z.string().min(1).max(120),
  contactEmail: z.string().email(),
  contactPhone: z.string().max(40).optional(),
  notes: z.string().max(2000).optional(),
  files: z.array(FileSpec).min(1).max(10),
});

const EditRowBody = z.object({
  name: z.string().optional(),
  sku: z.string().optional(),
  brand: z.string().optional(),
  description: z.string().optional(),
  categorySlug: z.string().optional(),
  unitOfMeasure: z.enum(['each', 'lb', 'oz', 'kg', 'g', 'pack']).optional(),
  priceCents: z.number().int().min(0).optional(),
  compareAtPriceCents: z.number().int().min(0).nullable().optional(),
  initialStock: z.number().int().min(0).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  tags: z.array(z.string()).optional(),
  allergens: z.array(z.string()).optional(),
  skipped: z.boolean().optional(),
});

const CommitBody = z.object({
  targetStoreId: z.string().uuid().nullable(),
  newStoreSlug: z.string().min(1).max(60).optional(),
});

@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  // -------- PUBLIC intake (no auth) --------
  @Post()
  create(@Body() body: unknown, @Req() req: FastifyRequest) {
    const parsed = CreateBody.parse(body);
    const ip = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim()
      ?? (req as any).ip
      ?? null;
    return this.imports.createSubmission(parsed, ip);
  }
}

@Controller('admin/imports')
@StaffOnly()
export class AdminImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get()
  list() {
    return this.imports.list();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.imports.get(id);
  }

  @Post(':id/parse')
  parse(@Param('id') id: string) {
    return this.imports.parse(id);
  }

  @Post(':id/mark-ready')
  markReady(@Param('id') id: string) {
    return this.imports.bulkMarkReady(id);
  }

  @Patch(':id/rows/:rowId')
  editRow(@Param('id') _id: string, @Param('rowId') rowId: string, @Body() body: unknown) {
    const parsed = EditRowBody.parse(body);
    return this.imports.editRow(rowId, parsed);
  }

  @Post(':id/commit')
  commit(@Param('id') id: string, @Body() body: unknown) {
    const parsed = CommitBody.parse(body);
    return this.imports.commit(id, parsed);
  }
}
