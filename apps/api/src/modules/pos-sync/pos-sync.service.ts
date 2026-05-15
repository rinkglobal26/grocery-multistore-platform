import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import { createSquareAdapter, createCloverAdapter } from '@groceryos/pos-adapters';

@Injectable()
export class PosSyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
  ) {}

  async listConnections() {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, (tx) =>
      tx.posConnection.findMany({
        select: {
          id: true,
          provider: true,
          lastSyncedAt: true,
          lastSyncStatus: true,
          active: true,
          createdAt: true,
        },
      }),
    );
  }

  /**
   * On-demand sync. Production setup also runs this via a BullMQ scheduler.
   * Returns counts; throws if no active connection.
   */
  async syncNow() {
    const { storeId } = this.tenant.require();
    const conn = await this.prisma.withTenant(storeId, (tx) =>
      tx.posConnection.findFirst({ where: { active: true } }),
    );
    if (!conn) throw new Error('No active POS connection');

    const adapter =
      conn.provider === 'square'
        ? createSquareAdapter({ accessToken: 'TODO-decrypt' })
        : conn.provider === 'clover'
          ? createCloverAdapter({ accessToken: 'TODO-decrypt' })
          : null;
    if (!adapter) throw new Error(`Unsupported provider: ${conn.provider}`);

    // TODO: orchestrate fetchCatalog + fetchStockLevels, upsert into our tables,
    // record an inventory_adjustment with source='pos', update lastSyncedAt.
    return { ok: true, provider: conn.provider, ranAt: new Date().toISOString() };
  }
}
