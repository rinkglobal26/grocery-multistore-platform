import { Module, MiddlewareConsumer, NestModule, NotFoundException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';
import { PrismaClient } from '@groceryos/db';
import { PrismaModule } from './common/prisma/prisma.module';
import { TenantContextModule } from './common/tenant/tenant.module';
import { TenantContextService } from './common/tenant/tenant.context';
import { SharedAuthModule } from './common/auth/auth.shared-module';
import { AuthModule } from './modules/auth/auth.module';
import { StoresModule } from './modules/stores/stores.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { StorefrontModule } from './modules/storefront/storefront.module';
import { CartModule } from './modules/cart/cart.module';
import { OrdersModule } from './modules/orders/orders.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { MediaModule } from './modules/media/media.module';
import { ImportsModule } from './modules/imports/imports.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { DeliveryModule } from './modules/delivery/delivery.module';
import { PosSyncModule } from './modules/pos-sync/pos-sync.module';
import { HealthModule } from './modules/health/health.module';

const tenantResolverPrisma = new PrismaClient();
const tenantContext = new TenantContextService();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    TenantContextModule,
    SharedAuthModule,
    AuthModule,
    StoresModule,
    CatalogModule,
    StorefrontModule,
    CartModule,
    PaymentsModule, // before OrdersModule so OrdersService can inject PaymentsService
    OrdersModule,
    InventoryModule,
    DashboardModule,
    MediaModule,
    ImportsModule,
    DeliveryModule,
    PosSyncModule,
    HealthModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(async (req: FastifyRequest['raw'], _res: unknown, next: (err?: unknown) => void) => {
        try {
          const slug = this.resolveSlug(req);

          if (!slug) {
            next();
            return;
          }

          const store = await tenantResolverPrisma.store.findUnique({
            where: { slug },
            include: { modules: true },
          });

          if (!store || store.status === 'cancelled') {
            throw new NotFoundException(`Store '${slug}' not found`);
          }

          const enabledModules = store.modules.filter((m) => m.enabled).map((m) => m.moduleKey);
          tenantContext.run(
            { storeId: store.id, storeSlug: store.slug, enabledModules },
            () => next(),
          );
        } catch (err) {
          next(err);
        }
      })
      .forRoutes('*');
  }

  private resolveSlug(req: FastifyRequest['raw']): string | undefined {
    const explicit = req.headers['x-store-slug'];
    if (typeof explicit === 'string' && explicit) return explicit;

    const host = (req.headers.host ?? '').toString().split(':')[0];
    if (!host) return undefined;

    const parts = host.split('.');
    if (parts.length < 2) return undefined;
    const first = parts[0];
    if (!first || first === 'api' || first === 'admin' || first === 'platform') return undefined;
    return first;
  }
}
