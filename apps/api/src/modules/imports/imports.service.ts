import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MediaService } from '../media/media.service';
import { ImportParserService } from './import-parser.service';
import type {
  CommitImportDto,
  CommitImportInput,
  CreateImportSubmissionDto,
  CreateImportSubmissionInput,
  ImportFileDto,
  ImportFileKindDto,
  ImportStagingRowDto,
  ImportSubmissionDto,
  MappedProductRow,
} from '@groceryos/types';

const MAX_FILES_PER_SUBMISSION = 10;
const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly parser: ImportParserService,
  ) {}

  // ---------------------------------------------------------------------
  // PUBLIC: intake — anyone can submit, but we capture IP + rate-limit
  // upstream via the global throttler.
  // ---------------------------------------------------------------------
  async createSubmission(
    input: CreateImportSubmissionInput,
    submittedIp: string | null,
  ): Promise<CreateImportSubmissionDto> {
    if (input.files.length === 0) throw new BadRequestException('At least one file is required');
    if (input.files.length > MAX_FILES_PER_SUBMISSION) {
      throw new BadRequestException(`Up to ${MAX_FILES_PER_SUBMISSION} files per submission`);
    }
    for (const f of input.files) {
      if (f.sizeBytes > MAX_FILE_BYTES) {
        throw new BadRequestException(
          `${f.filename} is ${(f.sizeBytes / 1024 / 1024).toFixed(1)} MB — limit is 25 MB`,
        );
      }
    }

    const submission = await this.prisma.importSubmission.create({
      data: {
        storeName: input.storeName.trim(),
        contactName: input.contactName.trim(),
        contactEmail: input.contactEmail.trim().toLowerCase(),
        contactPhone: input.contactPhone?.trim(),
        notes: input.notes?.trim(),
        status: 'new',
        submittedIp,
        files: {
          create: input.files.map((f) => ({
            kind: this.kindFromFilename(f.filename),
            filename: f.filename,
            sizeBytes: f.sizeBytes,
            // s3Key / publicUrl filled in by presign loop below
            s3Key: '',
            publicUrl: '',
          })),
        },
      },
      include: { files: true },
    });

    // For each file, mint a presigned PUT URL and update the row with the
    // S3 key / public URL it'll end up at.
    const uploads = [];
    for (const file of submission.files) {
      const contentType = this.contentTypeFromFilename(file.filename);
      const presign = await this.media.presignForImport({
        submissionId: submission.id,
        filename: file.filename,
        contentType,
      });
      await this.prisma.importFile.update({
        where: { id: file.id },
        data: { s3Key: presign.key, publicUrl: presign.publicUrl },
      });
      uploads.push({
        fileId: file.id,
        filename: file.filename,
        uploadUrl: presign.uploadUrl,
        publicUrl: presign.publicUrl,
        expiresIn: presign.expiresIn,
      });
    }

    const fresh = await this.prisma.importSubmission.findUnique({
      where: { id: submission.id },
      include: { files: true },
    });

    return {
      submission: this.toSubmissionDto(fresh!),
      uploads,
    };
  }

  // ---------------------------------------------------------------------
  // STAFF: list + detail
  // ---------------------------------------------------------------------
  async list(): Promise<ImportSubmissionDto[]> {
    const subs = await this.prisma.importSubmission.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { files: true, rows: true },
    });
    return subs.map((s) => this.toSubmissionDto(s));
  }

  async get(id: string): Promise<{
    submission: ImportSubmissionDto;
    rows: ImportStagingRowDto[];
  }> {
    const s = await this.prisma.importSubmission.findUnique({
      where: { id },
      include: { files: true, rows: { orderBy: [{ fileId: 'asc' }, { rowIndex: 'asc' }] } },
    });
    if (!s) throw new NotFoundException();
    return {
      submission: this.toSubmissionDto(s),
      rows: s.rows.map((r) => this.toRowDto(r)),
    };
  }

  // ---------------------------------------------------------------------
  // STAFF: parse uploaded files into staging rows.
  // Idempotent — re-parsing replaces existing staging rows for that file.
  // ---------------------------------------------------------------------
  async parse(submissionId: string): Promise<{ filesParsed: number; rowsCreated: number }> {
    const submission = await this.prisma.importSubmission.findUnique({
      where: { id: submissionId },
      include: { files: true },
    });
    if (!submission) throw new NotFoundException();

    let totalFilesParsed = 0;
    let totalRows = 0;

    for (const file of submission.files) {
      if (file.kind !== 'xlsx' && file.kind !== 'csv') {
        await this.prisma.importFile.update({
          where: { id: file.id },
          data: { parserNote: `Skipped: ${file.kind} files need manual transcription for now.` },
        });
        continue;
      }
      try {
        const body = await this.media.getObject(file.s3Key);
        const result = this.parser.parse(file.filename, undefined, body);

        // Replace any prior staging rows for this file.
        await this.prisma.importStagingRow.deleteMany({ where: { fileId: file.id } });
        await this.prisma.importStagingRow.createMany({
          data: result.rows.map((r) => {
            const status = this.validateMappedRow(r.mapped) ? 'mapped' : 'error';
            const errorMessage = status === 'error' ? this.validationMessage(r.mapped) : null;
            return {
              submissionId,
              fileId: file.id,
              rowIndex: r.rowIndex,
              originalJson: r.original as any,
              mappedJson: r.mapped as any,
              status,
              errorMessage,
            };
          }),
        });
        await this.prisma.importFile.update({
          where: { id: file.id },
          data: { parsedRowCount: result.rowCount, parserNote: result.note ?? null },
        });
        totalFilesParsed++;
        totalRows += result.rowCount;
      } catch (e) {
        this.logger.error(`Parse failed for ${file.filename}: ${(e as Error).message}`);
        await this.prisma.importFile.update({
          where: { id: file.id },
          data: { parserNote: `Parse failed: ${(e as Error).message}` },
        });
      }
    }

    await this.prisma.importSubmission.update({
      where: { id: submissionId },
      data: { status: totalRows > 0 ? 'cleaning' : 'in_review' },
    });

    return { filesParsed: totalFilesParsed, rowsCreated: totalRows };
  }

  // ---------------------------------------------------------------------
  // STAFF: edit a single row's mapped values (cleanup).
  // ---------------------------------------------------------------------
  async editRow(
    rowId: string,
    patch: Partial<MappedProductRow> & { skipped?: boolean },
  ): Promise<ImportStagingRowDto> {
    const existing = await this.prisma.importStagingRow.findUnique({ where: { id: rowId } });
    if (!existing) throw new NotFoundException();

    if (patch.skipped) {
      const updated = await this.prisma.importStagingRow.update({
        where: { id: rowId },
        data: { status: 'skipped', errorMessage: null },
      });
      return this.toRowDto(updated);
    }

    const merged: Partial<MappedProductRow> = {
      ...(existing.mappedJson as any),
      ...patch,
    };

    const valid = this.validateMappedRow(merged);
    const updated = await this.prisma.importStagingRow.update({
      where: { id: rowId },
      data: {
        mappedJson: merged as any,
        status: valid ? 'ready' : 'error',
        errorMessage: valid ? null : this.validationMessage(merged),
      },
    });
    return this.toRowDto(updated);
  }

  async bulkMarkReady(submissionId: string): Promise<{ ready: number; errors: number }> {
    const rows = await this.prisma.importStagingRow.findMany({
      where: { submissionId, status: { in: ['mapped', 'edited', 'error'] } },
    });
    let ready = 0;
    let errors = 0;
    for (const r of rows) {
      const valid = this.validateMappedRow(r.mappedJson as any);
      await this.prisma.importStagingRow.update({
        where: { id: r.id },
        data: {
          status: valid ? 'ready' : 'error',
          errorMessage: valid ? null : this.validationMessage(r.mappedJson as any),
        },
      });
      if (valid) ready++;
      else errors++;
    }
    return { ready, errors };
  }

  // ---------------------------------------------------------------------
  // STAFF: commit — turn ready rows into real Products / Variants / Inventory
  // inside the target store, scoped via RLS.
  // ---------------------------------------------------------------------
  async commit(submissionId: string, input: CommitImportInput): Promise<CommitImportDto> {
    const submission = await this.prisma.importSubmission.findUnique({
      where: { id: submissionId },
      include: { rows: { where: { status: 'ready' } } },
    });
    if (!submission) throw new NotFoundException();
    if (submission.rows.length === 0) {
      throw new BadRequestException('No rows in `ready` status — nothing to commit.');
    }

    // Resolve or create the target store.
    let targetStore = input.targetStoreId
      ? await this.prisma.store.findUnique({ where: { id: input.targetStoreId } })
      : null;

    if (!targetStore) {
      const slug = (input.newStoreSlug ?? submission.storeName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || `store-${submission.id.slice(0, 8)}`;
      const existing = await this.prisma.store.findUnique({ where: { slug } });
      if (existing) {
        throw new ConflictException(
          `Slug "${slug}" is already taken. Pass targetStoreId to import into an existing store, or pick a different newStoreSlug.`,
        );
      }
      targetStore = await this.prisma.store.create({
        data: {
          slug,
          name: submission.storeName,
          status: 'trial',
          settingsJson: { acceptPayAtPickup: true, acceptCardPayments: false },
        },
      });
      this.logger.log(`Created store "${slug}" for submission ${submission.id}`);
    }

    let productsCreated = 0;
    let rowsErrored = 0;

    // Use the tenant-scoped Prisma transaction so RLS applies on inserts.
    await this.prisma.withTenant(targetStore.id, async (tx) => {
      // Cache categories by slug so we don't re-create them per row.
      const categoryCache = new Map<string, string>();

      for (const row of submission.rows) {
        const mapped = row.mappedJson as MappedProductRow;
        try {
          // Ensure category exists for this row (if specified).
          let categoryId: string | null = null;
          if (mapped.categorySlug) {
            const cached = categoryCache.get(mapped.categorySlug);
            if (cached) {
              categoryId = cached;
            } else {
              const existing = await tx.category.findUnique({
                where: { storeId_slug: { storeId: targetStore!.id, slug: mapped.categorySlug } },
              });
              const cat = existing
                ? existing
                : await tx.category.create({
                    data: {
                      storeId: targetStore!.id,
                      slug: mapped.categorySlug,
                      name: this.titleCase(mapped.categorySlug.replace(/-/g, ' ')),
                    },
                  });
              categoryCache.set(mapped.categorySlug, cat.id);
              categoryId = cat.id;
            }
          }

          const productSlug = this.uniqueSlug(mapped.name, mapped.sku);
          const sku = mapped.sku || this.generateSku(mapped.name);

          const product = await tx.product.create({
            data: {
              storeId: targetStore!.id,
              categoryId,
              sku,
              slug: productSlug,
              name: mapped.name,
              description: mapped.description ?? null,
              brand: mapped.brand ?? null,
              unitOfMeasure: mapped.unitOfMeasure,
              imageUrls: [],
              tags: mapped.tags ?? [],
              allergens: mapped.allergens ?? [],
              status: 'active',
            },
          });
          const variant = await tx.productVariant.create({
            data: {
              productId: product.id,
              storeId: targetStore!.id,
              name: 'Default',
              sku,
              priceCents: mapped.priceCents,
              compareAtPriceCents: mapped.compareAtPriceCents ?? null,
              isDefault: true,
            },
          });
          await tx.inventoryLevel.create({
            data: {
              storeId: targetStore!.id,
              variantId: variant.id,
              locationId: 'main',
              quantityOnHand: mapped.initialStock ?? 0,
              lowStockThreshold: mapped.lowStockThreshold ?? 5,
            },
          });
          if (mapped.initialStock && mapped.initialStock > 0) {
            await tx.inventoryAdjustment.create({
              data: {
                storeId: targetStore!.id,
                variantId: variant.id,
                delta: mapped.initialStock,
                reason: 'received',
                source: 'import',
              },
            });
          }

          await this.prisma.importStagingRow.update({
            where: { id: row.id },
            data: { status: 'imported', importedProductId: product.id },
          });
          productsCreated++;
        } catch (e) {
          rowsErrored++;
          await this.prisma.importStagingRow.update({
            where: { id: row.id },
            data: { status: 'error', errorMessage: (e as Error).message },
          });
        }
      }
    });

    await this.prisma.importSubmission.update({
      where: { id: submissionId },
      data: {
        status: 'imported',
        targetStoreId: targetStore.id,
        importedAt: new Date(),
      },
    });

    return {
      storeId: targetStore.id,
      storeSlug: targetStore.slug,
      productsCreated,
      rowsSkipped: 0,
      rowsErrored,
    };
  }

  // ---------------------------------------------------------------------
  // Validation helpers
  // ---------------------------------------------------------------------
  private validateMappedRow(r: Partial<MappedProductRow>): r is MappedProductRow {
    return !!(r.name && typeof r.priceCents === 'number' && r.priceCents >= 0 && r.unitOfMeasure);
  }

  private validationMessage(r: Partial<MappedProductRow>): string {
    const missing: string[] = [];
    if (!r.name) missing.push('name');
    if (typeof r.priceCents !== 'number') missing.push('priceCents');
    if (!r.unitOfMeasure) missing.push('unitOfMeasure');
    return missing.length ? `Missing: ${missing.join(', ')}` : 'Invalid row';
  }

  // ---------------------------------------------------------------------
  // Misc helpers
  // ---------------------------------------------------------------------
  private kindFromFilename(filename: string): ImportFileKindDto {
    const ext = (filename.match(/\.[a-z0-9]+$/i)?.[0] ?? '').toLowerCase();
    if (ext === '.xlsx' || ext === '.xls' || ext === '.xlsm') return 'xlsx';
    if (ext === '.csv' || ext === '.tsv') return 'csv';
    if (ext === '.pdf') return 'pdf';
    if (['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'].includes(ext)) return 'image';
    return 'other';
  }

  private contentTypeFromFilename(filename: string): string {
    const ext = (filename.match(/\.[a-z0-9]+$/i)?.[0] ?? '').toLowerCase();
    const map: Record<string, string> = {
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.xls': 'application/vnd.ms-excel',
      '.csv': 'text/csv',
      '.tsv': 'text/tab-separated-values',
      '.pdf': 'application/pdf',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.heic': 'image/heic',
    };
    return map[ext] ?? 'application/octet-stream';
  }

  private uniqueSlug(name: string, sku?: string): string {
    const base = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50);
    return sku ? `${base}-${sku.toLowerCase().replace(/[^a-z0-9]+/g, '')}`.slice(0, 60) : `${base}-${Date.now().toString(36).slice(-4)}`;
  }

  private generateSku(name: string): string {
    return (
      name
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 16) +
      '-' +
      Math.random().toString(36).slice(2, 6).toUpperCase()
    );
  }

  private titleCase(s: string): string {
    return s
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  // ---------------------------------------------------------------------
  // DTO shaping
  // ---------------------------------------------------------------------
  private toSubmissionDto(s: any): ImportSubmissionDto {
    const rowCounts = {
      total: s.rows?.length ?? 0,
      ready: s.rows?.filter((r: any) => r.status === 'ready').length ?? 0,
      error: s.rows?.filter((r: any) => r.status === 'error').length ?? 0,
      imported: s.rows?.filter((r: any) => r.status === 'imported').length ?? 0,
    };
    return {
      id: s.id,
      storeName: s.storeName,
      contactName: s.contactName,
      contactEmail: s.contactEmail,
      contactPhone: s.contactPhone,
      notes: s.notes,
      status: s.status,
      targetStoreId: s.targetStoreId,
      targetStoreSlug: null, // populated on demand if needed
      reviewedByUserId: s.reviewedByUserId,
      importedAt: s.importedAt?.toISOString() ?? null,
      createdAt: s.createdAt.toISOString(),
      files: (s.files ?? []).map(
        (f: any): ImportFileDto => ({
          id: f.id,
          kind: f.kind,
          filename: f.filename,
          sizeBytes: f.sizeBytes,
          publicUrl: f.publicUrl,
          parsedRowCount: f.parsedRowCount,
          parserNote: f.parserNote,
        }),
      ),
      rowCounts,
    };
  }

  private toRowDto(r: any): ImportStagingRowDto {
    return {
      id: r.id,
      fileId: r.fileId,
      rowIndex: r.rowIndex,
      originalJson: r.originalJson,
      mappedJson: r.mappedJson,
      status: r.status,
      errorMessage: r.errorMessage,
      importedProductId: r.importedProductId,
    };
  }
}
