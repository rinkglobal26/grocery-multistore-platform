import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { TenantContextService } from '../../common/tenant/tenant.context';
import type { DashboardMetricsDto, OrderStatusDto } from '@groceryos/types';

const OPEN_STATUSES: OrderStatusDto[] = [
  'pending_payment',
  'confirmed',
  'picking',
  'packed',
  'ready',
  'out_for_delivery',
];

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
  ) {}

  async metrics(): Promise<DashboardMetricsDto> {
    const { storeId } = this.tenant.require();

    return this.prisma.withTenant(storeId, async (tx) => {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);

      // Today's orders (excluding cancelled)
      const todayOrders = await tx.order.findMany({
        where: {
          createdAt: { gte: startOfToday },
          status: { not: 'cancelled' },
        },
        select: { totalCents: true },
      });

      const todayRevenue = todayOrders.reduce((s, o) => s + o.totalCents, 0);

      const openOrders = await tx.order.count({
        where: { status: { in: OPEN_STATUSES as any } },
      });

      // Recent (last 10 across all statuses)
      const recent = await tx.order.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { customer: true },
      });

      // Top products in the last 7 days, by quantity sold (excluding cancelled)
      // Done via a raw aggregation since Prisma's groupBy can't join.
      const topRaw: Array<{ product_slug: string; product_name: string; qty: bigint; revenue: bigint }> =
        await tx.$queryRawUnsafe(`
          SELECT p.slug AS product_slug,
                 p.name AS product_name,
                 SUM(oi.quantity)::bigint AS qty,
                 SUM(oi.quantity * oi.unit_price_cents)::bigint AS revenue
          FROM order_items oi
          JOIN orders o ON o.id = oi.order_id
          JOIN product_variants v ON v.id = oi.variant_id
          JOIN products p ON p.id = v.product_id
          WHERE o.created_at >= $1
            AND o.status <> 'cancelled'
          GROUP BY p.slug, p.name
          ORDER BY qty DESC
          LIMIT 5
        `, weekAgo);

      // Low stock (variants where on_hand - reserved <= threshold)
      const lowStockRows = await tx.inventoryLevel.findMany({
        where: {},
        include: { variant: { include: { product: true } } },
      });
      const lowStockItems = lowStockRows
        .filter((l) => l.quantityOnHand - l.quantityReserved <= l.lowStockThreshold)
        .slice(0, 10)
        .map((l) => ({
          variantId: l.variantId,
          productName: l.variant.product.name,
          variantName: l.variant.name,
          quantityOnHand: l.quantityOnHand,
          lowStockThreshold: l.lowStockThreshold,
        }));

      return {
        todayRevenue: { cents: todayRevenue, currency: 'USD' },
        todayOrders: todayOrders.length,
        openOrders,
        lowStockCount: lowStockRows.filter(
          (l) => l.quantityOnHand - l.quantityReserved <= l.lowStockThreshold,
        ).length,
        recentOrders: recent.map((o) => ({
          id: o.id,
          number: o.number,
          status: o.status as OrderStatusDto,
          total: { cents: o.totalCents, currency: 'USD' },
          customerName:
            [o.customer.firstName, o.customer.lastName].filter(Boolean).join(' ') ||
            o.customer.email,
          createdAt: o.createdAt.toISOString(),
        })),
        topProducts: topRaw.map((r) => ({
          productSlug: r.product_slug,
          productName: r.product_name,
          quantitySold: Number(r.qty),
          revenue: { cents: Number(r.revenue), currency: 'USD' },
        })),
        lowStockItems,
      };
    });
  }
}
