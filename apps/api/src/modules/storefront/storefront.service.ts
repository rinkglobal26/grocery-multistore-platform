import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import { StoresService } from '../stores/stores.service';
import type { StorefrontHomeDto } from '@groceryos/types';

@Injectable()
export class StorefrontService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
    private readonly stores: StoresService,
  ) {}

  async getHome(): Promise<StorefrontHomeDto> {
    const tc = this.tenant.require();
    const [store, blocks] = await Promise.all([
      this.stores.getBySlug(tc.storeSlug),
      this.prisma.withTenant(tc.storeId, async (tx) =>
        tx.storefrontBlock.findMany({
          where: { publishedAt: { not: null } },
          orderBy: { position: 'asc' },
        }),
      ),
    ]);

    return {
      store,
      blocks: blocks.map((b) => ({
        id: b.id,
        kind: b.kind as any,
        position: b.position,
        content: b.contentJson as Record<string, unknown>,
      })),
    };
  }
}
