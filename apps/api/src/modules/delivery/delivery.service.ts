import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import type { DeliverySlotDto } from '@groceryos/types';

@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
  ) {}

  async listSlots(type?: 'pickup' | 'delivery' | 'curbside'): Promise<DeliverySlotDto[]> {
    const { storeId } = this.tenant.require();
    return this.prisma.withTenant(storeId, async (tx) => {
      const rows = await tx.deliverySlot.findMany({
        where: {
          startsAt: { gt: new Date() },
          ...(type ? { type } : {}),
        },
        orderBy: { startsAt: 'asc' },
        take: 100,
      });
      return rows.map((s) => ({
        id: s.id,
        type: s.type,
        startsAt: s.startsAt.toISOString(),
        endsAt: s.endsAt.toISOString(),
        available: s.booked < s.capacity,
      }));
    });
  }
}
